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
     */
    public function update(Request $request, AboutTeamMember $member): JsonResponse
    {
        $data = $request->validate([
            'linkedin' => ['nullable', 'url', 'max:255'],
            'github'   => ['nullable', 'url', 'max:255'],
            'email'    => ['nullable', 'email', 'max:255'],
            'phone'    => ['nullable', 'string', 'max:50'],
        ]);

        $member->update($data);

        ActivityLogger::log(
            $request->user(),
            'about.update',
            "team_member:{$member->team_member_id}",
            "Updated About page contact for {$member->member_key}"
        );

        return $this->success($member->refresh(), 'About team member updated');
    }
}
