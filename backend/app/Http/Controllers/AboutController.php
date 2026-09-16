<?php

namespace App\Http\Controllers;

use App\Models\AboutTeamMember;
use App\Services\ActivityLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AboutController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/about/team — team contact rows for the About Us page.
     * Visible to any authenticated user (the About page itself is not
     * permission-gated); only the update route requires system.admin.
     */
    public function team(Request $request): JsonResponse
    {
        return $this->success(
            AboutTeamMember::query()->orderBy('sort_order')->get(),
            'About team retrieved'
        );
    }

    /**
     * PUT /api/about/team/{member} — Super Admin edits a member's contact
     * info (linkedin / github / email / phone) from the About page.
     * Accepts either numeric team_member_id or string member_key (bakhshi/hemat).
     * If no row exists yet (fresh DB without seed), it is created on-the-fly
     * so superadmin edits are not silently skipped.
     */
    public function update(Request $request, string $member): JsonResponse
    {
        $data = $request->validate([
            'linkedin' => ['nullable', 'url', 'max:255'],
            'github'   => ['nullable', 'url', 'max:255'],
            'email'    => ['nullable', 'email', 'max:255'],
            'phone'    => ['nullable', 'string', 'max:50'],
        ]);

        // Resolve by numeric id first, then by member_key. Create if missing.
        $memberModel = null;
        if (is_numeric($member)) {
            $memberModel = AboutTeamMember::where('team_member_id', (int) $member)->first();
        }
        if (!$memberModel) {
            $allowed = ['bakhshi' => 1, 'hemat' => 2];
            // If the key is known, use it; otherwise fall back to raw string (will still create)
            $key = strtolower(trim($member));
            $sort = $allowed[$key] ?? 99;
            $memberModel = AboutTeamMember::firstOrCreate(
                ['member_key' => $key],
                ['sort_order' => $sort]
            );
        }

        $memberModel->update($data);

        ActivityLogger::log(
            $request->user(),
            'about.update',
            "team_member:{$memberModel->team_member_id}",
            "Updated About page contact for {$memberModel->member_key}"
        );

        return $this->success($memberModel->refresh(), 'About team member updated');
    }
}
