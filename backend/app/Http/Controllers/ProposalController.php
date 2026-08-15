<?php

namespace App\Http\Controllers;

use App\Models\Proposal;
use App\Models\StudentProgram;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * Research proposals (FR-117..121): only file paths are stored; re-submitting
 * creates a new version (FR-121). History is preserved — no deletion.
 */
class ProposalController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $allowedDepartments = OrgScopeService::allowedDepartmentIds($request->user());

        $query = Proposal::query()
            ->whereHas('studentProgram', fn ($q) => $q->whereIn('department_id', $allowedDepartments))
            ->with(['studentProgram.student']);

        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
        }
        if ($request->filled('search')) {
            $query->where('title', 'like', "%{$request->input('search')}%");
        }

        return $this->success(
            $query->orderByDesc('version')->paginate((int) $request->input('per_page', 15)),
            'Proposals retrieved'
        );
    }

    /**
     * POST /proposals — first submission (version 1).
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'title'              => ['required', 'string', 'min:3', 'max:500'],
            'pdf'                => ['nullable', 'file', 'mimes:pdf', 'max:20480'],
            'word'               => ['nullable', 'file', 'mimes:doc,docx', 'max:20480'],
            'submission_date'    => ['nullable', 'date'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('Student program outside your organizational scope', [], 403);
        }

        $files = $this->storeFiles($request);

        $proposal = Proposal::create([
            'student_program_id' => $data['student_program_id'],
            'title'              => $data['title'],
            'pdf_path'           => $files['pdf'],
            'word_path'          => $files['word'],
            'submission_date'    => $data['submission_date'] ?? null,
            'version'            => 1,
        ]);

        ActivityLogger::log($request->user(), 'proposal.create', "proposal:{$proposal->proposal_id}", "Submitted proposal v1: {$proposal->title}");

        return $this->success(['id' => $proposal->proposal_id, 'version' => 1], 'Proposal submitted', 201);
    }

    /**
     * POST /proposals/upload — re-submission creates the next version (FR-121).
     */
    public function upload(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'title'              => ['sometimes', 'string', 'min:3', 'max:500'],
            'pdf'                => ['nullable', 'file', 'mimes:pdf', 'max:20480', 'required_without:word'],
            'word'               => ['nullable', 'file', 'mimes:doc,docx', 'max:20480', 'required_without:pdf'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('Student program outside your organizational scope', [], 403);
        }

        $latest = Proposal::where('student_program_id', $data['student_program_id'])->max('version') ?? 0;
        $nextVersion = $latest + 1;

        $previous = Proposal::where('student_program_id', $data['student_program_id'])
            ->where('version', $latest)
            ->first();

        $files = $this->storeFiles($request);

        $proposal = Proposal::create([
            'student_program_id' => $data['student_program_id'],
            'title'              => $data['title'] ?? ($previous->title ?? 'Untitled proposal'),
            'pdf_path'           => $files['pdf'],
            'word_path'          => $files['word'],
            'submission_date'    => now()->toDateString(),
            'version'            => $nextVersion,
        ]);

        ActivityLogger::log($request->user(), 'proposal.upload', "proposal:{$proposal->proposal_id}", "Uploaded proposal v{$nextVersion}");

        return $this->success(['id' => $proposal->proposal_id, 'version' => $nextVersion], 'Proposal version uploaded', 201);
    }

    public function show(Request $request, Proposal $proposal): JsonResponse
    {
        if (! $this->proposalInScope($request->user(), $proposal)) {
            return $this->error('Proposal outside your organizational scope', [], 403);
        }

        return $this->success($proposal->load('studentProgram.student'), 'Proposal retrieved');
    }

    public function update(Request $request, Proposal $proposal): JsonResponse
    {
        if (! $this->proposalInScope($request->user(), $proposal)) {
            return $this->error('Proposal outside your organizational scope', [], 403);
        }

        $data = $request->validate([
            'title'           => ['sometimes', 'string', 'min:3', 'max:500'],
            'submission_date' => ['sometimes', 'nullable', 'date'],
        ]);

        $proposal->update($data);

        ActivityLogger::log($request->user(), 'proposal.update', "proposal:{$proposal->proposal_id}", 'Updated proposal metadata');

        return $this->success(['id' => $proposal->proposal_id], 'Proposal updated');
    }

    /**
     * GET /proposals/{proposal}/download/{type} — stream the stored proposal
     * file (FR-117: view/download). `type` is one of `pdf` | `word`; the path
     * itself always comes from the database, never from user input.
     */
    public function download(Request $request, Proposal $proposal, string $type)
    {
        if (! $this->proposalInScope($request->user(), $proposal)) {
            return $this->error('Proposal outside your organizational scope', [], 403);
        }

        $path = match ($type) {
            'pdf'  => $proposal->pdf_path,
            'word' => $proposal->word_path,
            default => null,
        };

        if ($path === null || ! Storage::disk('local')->exists($path)) {
            return $this->error('Proposal file not found', [], 404);
        }

        $name = 'proposal-v'.$proposal->version.'.'.($type === 'pdf' ? 'pdf' : 'docx');
        $disposition = $type === 'pdf' ? 'inline' : 'attachment';

        return Storage::disk('local')->response($path, $name, [], $disposition);
    }

    /**
     * @return array{pdf: string|null, word: string|null}
     */
    private function storeFiles(Request $request): array
    {
        $paths = ['pdf' => null, 'word' => null];

        if ($request->hasFile('pdf')) {
            $paths['pdf'] = Storage::disk('local')->putFile('uploads/proposals', $request->file('pdf'));
        }
        if ($request->hasFile('word')) {
            $paths['word'] = Storage::disk('local')->putFile('uploads/proposals', $request->file('word'));
        }

        return $paths;
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null
            && in_array($program->department_id, OrgScopeService::allowedDepartmentIds($user), true);
    }

    private function proposalInScope(User $user, Proposal $proposal): bool
    {
        return $this->programInScope($user, $proposal->student_program_id);
    }
}
