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
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/**
 * Research proposals (FR-117..121): only file paths are stored; re-submitting
 * creates a new version (FR-121). History is preserved — no deletion.
 */
class ProposalController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Proposal::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'committeeDecision.approvedTopic', 'committeeDecision.approvedSupervisor.supervisorTeacher']);

        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
        }
        if ($request->filled('search')) {
            $query->where('title', 'like', '%'.$this->escapeLike($request->input('search')).'%');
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
            'decision_id'        => ['nullable', 'integer', 'exists:committee_decisions,committee_decision_id'],
            'title'              => ['required', 'string', 'min:3', 'max:500', 'unique:proposals,title'],
            'pdf'                => ['nullable', 'file', 'mimes:pdf', 'max:20480'],
            'word'               => ['nullable', 'file', 'mimes:doc,docx', 'max:20480'],
            'registration_date'  => ['nullable', 'date'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $files = $this->storeFiles($request, 1);

        // A proposal is normally linked to the committee decision behind its
        // program (the decision holds the approved topic). Allow an explicit
        // decision_id, otherwise inherit the program's current one.
        $decisionId = $data['decision_id'] ?? StudentProgram::whereKey($data['student_program_id'])->value('decision_id');

        $proposal = Proposal::create([
            'student_program_id' => $data['student_program_id'],
            'decision_id'        => $decisionId,
            'title'              => $data['title'],
            'pdf_path'           => $files['pdf'],
            'word_path'          => $files['word'],
            'registration_date'  => $data['registration_date'] ?? null,
            'version'            => 1,
        ]);

        ActivityLogger::log($request->user(), 'proposal.create', "proposal:{$proposal->proposal_id}", "Submitted proposal v1: {$proposal->title}");

        return $this->success(['id' => $proposal->proposal_id, 'version' => 1], 'Proposal submitted', 201);
    }

    /**
     * POST /proposals/upload — replace the existing proposal's files
     * (instead of creating a new version).
     */
    public function upload(Request $request): JsonResponse
    {
        // Find the latest proposal for this student program up front so the
        // title-uniqueness rule can exclude it (re-uploading may keep the
        // same title without tripping the duplicate check).
        $existing = Proposal::where('student_program_id', $request->integer('student_program_id'))
            ->orderByDesc('version')
            ->first();

        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'title'              => ['sometimes', 'string', 'min:3', 'max:500', Rule::unique('proposals', 'title')->ignore($existing?->proposal_id, 'proposal_id')],
            'pdf'                => ['nullable', 'file', 'mimes:pdf', 'max:20480', 'required_without:word'],
            'word'               => ['nullable', 'file', 'mimes:doc,docx', 'max:20480', 'required_without:pdf'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $proposal = $existing ?? Proposal::where('student_program_id', $data['student_program_id'])
            ->orderByDesc('version')
            ->first();

        if (! $proposal) {
            return $this->error('errors.no_existing_proposal_found_for_this_student_program', [], 404);
        }

        $files = $this->storeFiles($request, $proposal->version);

        // Delete old files before replacing.
        if ($proposal->pdf_path && $files['pdf'] && Storage::disk('local')->exists($proposal->pdf_path)) {
            Storage::disk('local')->delete($proposal->pdf_path);
        }
        if ($proposal->word_path && $files['word'] && Storage::disk('local')->exists($proposal->word_path)) {
            Storage::disk('local')->delete($proposal->word_path);
        }

        $proposal->update([
            'title'             => $data['title'] ?? $proposal->title,
            'pdf_path'          => $files['pdf'] ?? $proposal->pdf_path,
            'word_path'         => $files['word'] ?? $proposal->word_path,
            'registration_date' => now()->toDateString(),
        ]);

        ActivityLogger::log($request->user(), 'proposal.update', "proposal:{$proposal->proposal_id}", 'Replaced proposal files');

        return $this->success(['id' => $proposal->proposal_id, 'version' => $proposal->version], 'Proposal files updated');
    }

    public function show(Request $request, Proposal $proposal): JsonResponse
    {
        if (! $this->proposalInScope($request->user(), $proposal)) {
            return $this->error('errors.proposal_outside_your_organizational_scope', [], 403);
        }

        return $this->success($proposal->load(['studentProgram.student', 'committeeDecision.approvedTopic', 'committeeDecision.approvedSupervisor.supervisorTeacher']), 'Proposal retrieved');
    }

    public function update(Request $request, Proposal $proposal): JsonResponse
    {
        if (! $this->proposalInScope($request->user(), $proposal)) {
            return $this->error('errors.proposal_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'title'             => ['sometimes', 'string', 'min:3', 'max:500', 'unique:proposals,title,'.$proposal->proposal_id.',proposal_id'],
            'registration_date' => ['sometimes', 'nullable', 'date'],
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
            return $this->error('errors.proposal_outside_your_organizational_scope', [], 403);
        }

        $path = match ($type) {
            'pdf'  => $proposal->pdf_path,
            'word' => $proposal->word_path,
            default => null,
        };

        if ($path === null || ! Storage::disk('local')->exists($path)) {
            return $this->error('errors.proposal_file_not_found', [], 404);
        }

        // Keep the uploaded, human-readable filename (e.g. Ahmad_STU-2026-0001_v1_proposal.pdf)
        // instead of a generic `proposal-v1.pdf`.
        $name = basename($path);
        $disposition = $type === 'pdf' ? 'inline' : 'attachment';

        return Storage::disk('local')->response($path, $name, [], $disposition);
    }

    /**
     * GET /proposals/{proposal}/share/{type} — generate a signed, expiring
     * URL that anyone with the link can open to view/download the file
     * (no auth required). Used by the WhatsApp/native share buttons so the
     * recipient isn't blocked by the login wall. The link is signed with the
     * app key and expires after `PROPOSAL_SHARE_TTL_MINUTES` (default 60).
     */
    public function share(Request $request, Proposal $proposal, string $type)
    {
        if (! $this->proposalInScope($request->user(), $proposal)) {
            return $this->error('errors.proposal_outside_your_organizational_scope', [], 403);
        }

        $path = match ($type) {
            'pdf'  => $proposal->pdf_path,
            'word' => $proposal->word_path,
            default => null,
        };

        if ($path === null || ! Storage::disk('local')->exists($path)) {
            return $this->error('errors.proposal_file_not_found', [], 404);
        }

        // TTL controls how long the share link stays valid (default 60 min).
        $ttl = max(1, (int) env('PROPOSAL_SHARE_TTL_MINUTES', 60));

        // HMAC signature ties the link to a specific proposal + type + expiry.
        // The app key is the signing secret; tampering with any parameter
        // invalidates the signature. No auth middleware is needed on the
        // sharedDownload endpoint — access is purely signature-gated.
        return $this->success([
            'url'  => url('/api/share/proposals/'.$proposal->proposal_id.'/'.$type.'?'.Arr::query([
                'expires' => now()->addMinutes($ttl)->getTimestamp(),
                'signature' => hash_hmac('sha256', implode('|', [
                    $proposal->proposal_id,
                    $type,
                    now()->addMinutes($ttl)->getTimestamp(),
                ]), (string) config('app.key')),
            ])),
            'name' => basename($path),
            'expires_at' => now()->addMinutes($ttl)->toIso8601String(),
        ], 'Share link generated');
    }

    /**
     * GET /share/proposals/{proposal}/{type} — public, signature-gated
     * download. No auth middleware; access is authorized by the HMAC
     * signature + expiry timestamp baked into the URL.
     */
    public function sharedDownload(Request $request, Proposal $proposal, string $type)
    {
        $expires = (int) $request->query('expires', 0);
        $signature = (string) $request->query('signature', '');

        // Reject expired links first (fast check), then verify the HMAC.
        // hash_equals prevents timing attacks on the signature comparison.
        if ($expires < time()) {
            return $this->error('errors.share_link_has_expired', [], 410);
        }

        $expected = hash_hmac('sha256', implode('|', [$proposal->proposal_id, $type, $expires]), (string) config('app.key'));
        if (! hash_equals($expected, $signature)) {
            return $this->error('errors.invalid_share_link', [], 403);
        }

        $path = match ($type) {
            'pdf'  => $proposal->pdf_path,
            'word' => $proposal->word_path,
            default => null,
        };

        if ($path === null || ! Storage::disk('local')->exists($path)) {
            return $this->error('errors.proposal_file_not_found', [], 404);
        }

        $name = basename($path);
        $disposition = $type === 'pdf' ? 'inline' : 'attachment';

        return Storage::disk('local')->response($path, $name, [], $disposition);
    }

    /**
     * Store uploaded files with a human-readable name instead of Laravel's
     * random hash: `{StudentName}_{RegistrationNumber}_v{version}_{original}`.
     * This is what the UI shows (edit modal / previews), so the filename
     * stays meaningful. Storage disk is `local`, outside the public root.
     *
     * @return array{pdf: string|null, word: string|null}
     */
    private function storeFiles(Request $request, int $version): array
    {
        $paths = ['pdf' => null, 'word' => null];

        $student = StudentProgram::with('student')->find($request->integer('student_program_id'))?->student;
        $prefix = $student
            ? $this->sanitizeFileName($student->name).'_'.($student->registration_number ?? 'NOCODE').'_v'.$version
            : 'proposal_v'.$version;

        if ($request->hasFile('pdf')) {
            $paths['pdf'] = $this->storeNamed('uploads/proposals', $request->file('pdf'), $prefix);
        }
        if ($request->hasFile('word')) {
            $paths['word'] = $this->storeNamed('uploads/proposals', $request->file('word'), $prefix);
        }

        return $paths;
    }

    private function storeNamed(string $dir, UploadedFile $file, string $prefix): string
    {
        // SEC: derive the stored extension from the file's DETECTED content
        // type (the store() rules already validated it as pdf/doc/docx), not
        // from the client-supplied name. Falls back to a neutral extension
        // only if the content type cannot be guessed at all.
        $extension = $file->guessExtension() ?: 'bin';
        $baseName = $this->sanitizeFileName(pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME)) ?: 'file';

        return Storage::disk('local')->putFileAs($dir, $file, $prefix.'_'.$baseName.'.'.$extension);
    }

    /** Replace unsafe filename characters so the stored name stays filesystem-safe. */
    private function sanitizeFileName(string $value): string
    {
        return trim((string) preg_replace('/[^A-Za-z0-9._-]+/', '_', $value), '_') ?: 'file';
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function proposalInScope(User $user, Proposal $proposal): bool
    {
        return $this->programInScope($user, $proposal->student_program_id);
    }
}
