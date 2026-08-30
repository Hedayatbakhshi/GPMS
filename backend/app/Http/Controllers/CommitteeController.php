<?php

namespace App\Http\Controllers;

use App\Models\Committee;
use App\Models\CommitteeDecision;
use App\Models\CommitteeMember;
use App\Models\CommitteeOpinion;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Defense committees (FR-111..113): a committee reviews suggestion forms and
 * records opinions (FR-114) before deciding on topic + supervisor (FR-115..116).
 */
class CommitteeController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $allowedDepartments = OrgScopeService::allowedDepartmentIds($request->user());

        $query = Committee::query()
            ->whereIn('department_id', $allowedDepartments)
            ->with(['department', 'degree', 'members.supervisorTeacher']);

        if ($request->filled('department_id')) {
            $query->where('department_id', $request->integer('department_id'));
        }
        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Committees retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'committee_name'          => ['required', 'string', 'min:2', 'max:255'],
            'department_id'           => ['required', 'integer', 'exists:departments,department_id'],
            'degree_id'               => ['required', 'integer', 'exists:degrees,degree_id'],
            'academic_year'           => ['nullable', 'string', 'max:20'],
            'status'                  => ['sometimes', 'in:active,inactive'],
            'members'                 => ['nullable', 'array'],
            'members.*.supervisor_teacher_id' => ['required', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
            'members.*.role'          => ['nullable', 'string', 'max:100'],
            'members.*.section'       => ['nullable', 'string', 'max:100'],
        ]);

        if (! in_array($data['department_id'], OrgScopeService::allowedDepartmentIds($request->user()), true)) {
            return $this->error('errors.department_outside_your_organizational_scope', [], 403);
        }

        $committee = Committee::create([
            'committee_name' => $data['committee_name'],
            'department_id'  => $data['department_id'],
            'degree_id'      => $data['degree_id'],
            'academic_year'  => $data['academic_year'] ?? null,
            'status'         => $data['status'] ?? 'active',
        ]);

        $memberIds = [];
        foreach ($data['members'] ?? [] as $member) {
            // Skip duplicate supervisor entries (unique committee+teacher key).
            if (in_array($member['supervisor_teacher_id'], $memberIds, true)) {
                continue;
            }
            $memberIds[] = $member['supervisor_teacher_id'];
            $committee->members()->create($member);
        }

        ActivityLogger::log($request->user(), 'committee.create', "committee:{$committee->committee_id}", "Created committee {$committee->committee_name}");

        return $this->success(['id' => $committee->committee_id], 'Committee created', 201);
    }

    public function show(Request $request, Committee $committee): JsonResponse
    {
        if (! $this->inScope($request->user(), $committee)) {
            return $this->error('errors.committee_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $committee->load(['department', 'degree', 'members.supervisorTeacher', 'opinions.supervisorTeacher']),
            'Committee retrieved'
        );
    }

    public function update(Request $request, Committee $committee): JsonResponse
    {
        if (! $this->inScope($request->user(), $committee)) {
            return $this->error('errors.committee_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'committee_name' => ['sometimes', 'string', 'min:2', 'max:255'],
            'department_id'  => ['sometimes', 'integer', 'exists:departments,department_id'],
            'degree_id'      => ['sometimes', 'integer', 'exists:degrees,degree_id'],
            'academic_year'  => ['sometimes', 'nullable', 'string', 'max:20'],
            'status'         => ['sometimes', 'in:active,inactive'],
        ]);

        if (isset($data['department_id']) && ! in_array($data['department_id'], OrgScopeService::allowedDepartmentIds($request->user()), true)) {
            return $this->error('errors.department_outside_your_organizational_scope', [], 403);
        }

        $committee->update($data);

        ActivityLogger::log($request->user(), 'committee.update', "committee:{$committee->committee_id}", 'Updated committee');

        return $this->success(['id' => $committee->committee_id], 'Committee updated');
    }

    /**
     * Delete is blocked once the committee has issued decisions.
     */
    public function destroy(Request $request, Committee $committee): JsonResponse
    {
        if (! $this->inScope($request->user(), $committee)) {
            return $this->error('errors.committee_outside_your_organizational_scope', [], 403);
        }

        if (CommitteeDecision::where('committee_id', $committee->committee_id)->exists()) {
            return $this->error('errors.committee_has_issued_decisions_and_cannot_be_deleted', [], 409);
        }

        if ($committee->opinions()->exists()) {
            return $this->error('errors.committee_has_recorded_opinions_and_cannot_be_deleted', [], 409);
        }

        $committee->delete();

        ActivityLogger::log($request->user(), 'committee.delete', "committee:{$committee->committee_id}", 'Deleted committee');

        return $this->success([], 'Committee deleted');
    }

    // ---- nested members (FR-112..113) ----

    public function members(Request $request, Committee $committee): JsonResponse
    {
        if (! $this->inScope($request->user(), $committee)) {
            return $this->error('errors.committee_outside_your_organizational_scope', [], 403);
        }

        return $this->success($committee->members()->with('supervisorTeacher')->get(), 'Committee members retrieved');
    }

    public function storeMember(Request $request, Committee $committee): JsonResponse
    {
        if (! $this->inScope($request->user(), $committee)) {
            return $this->error('errors.committee_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'supervisor_teacher_id' => ['required', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
            'role'                  => ['nullable', 'string', 'max:100'],
            'section'               => ['nullable', 'string', 'max:100'],
        ]);

        try {
            $member = $committee->members()->create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.this_supervisor_is_already_a_member_of_the_committee', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'committee.member-add', "committee_member:{$member->committee_member_id}", 'Added committee member');

        return $this->success(['id' => $member->committee_member_id], 'Committee member added', 201);
    }

    public function destroyMember(Request $request, Committee $committee, CommitteeMember $committeeMember): JsonResponse
    {
        if (! $this->inScope($request->user(), $committee)) {
            return $this->error('errors.committee_outside_your_organizational_scope', [], 403);
        }

        if ($committeeMember->committee_id !== $committee->committee_id) {
            return $this->error('errors.member_does_not_belong_to_this_committee', [], 422);
        }

        try {
            $committeeMember->delete();
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.member_has_recorded_opinions_and_cannot_be_removed', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'committee.member-remove', "committee_member:{$committeeMember->committee_member_id}", 'Removed committee member');

        return $this->success([], 'Committee member removed');
    }

    // ---- nested opinions (FR-114) ----

    public function opinions(Request $request, Committee $committee): JsonResponse
    {
        if (! $this->inScope($request->user(), $committee)) {
            return $this->error('errors.committee_outside_your_organizational_scope', [], 403);
        }

        return $this->success($committee->opinions()->with('supervisorTeacher')->get(), 'Committee opinions retrieved');
    }

    public function storeOpinion(Request $request, Committee $committee): JsonResponse
    {
        if (! $this->inScope($request->user(), $committee)) {
            return $this->error('errors.committee_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'supervisor_teacher_id' => ['required', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
            'opinion'               => ['nullable', 'string'],
            'recommendation'        => ['nullable', 'string'],
            'opinion_date'          => ['nullable', 'date'],
        ]);

        // FR-114: only a member of the committee may record an opinion. The
        // database enforces this too (composite FK to committee_members);
        // checking here returns a clean 422 instead of a constraint error.
        if (! $committee->members()->where('supervisor_teacher_id', $data['supervisor_teacher_id'])->exists()) {
            return $this->error('errors.supervisor_is_not_a_member_of_this_committee', [], 422);
        }

        try {
            $opinion = $committee->opinions()->create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000' || $e->getCode() === '45000') {
                return $this->error('errors.supervisor_is_not_a_member_of_this_committee', [], 422);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'committee.opinion', "committee_opinion:{$opinion->committee_opinion_id}", 'Recorded committee opinion');

        return $this->success(['id' => $opinion->committee_opinion_id], 'Committee opinion recorded', 201);
    }

    private function inScope(User $user, Committee $committee): bool
    {
        return in_array($committee->department_id, OrgScopeService::allowedDepartmentIds($user), true);
    }
}
