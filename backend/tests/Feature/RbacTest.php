<?php

namespace Tests\Feature;

use App\Models\Degree;
use App\Models\University;
use Tests\TestCase as BaseTestCase;

/**
 * RBAC tests — Testing Strategy §6. Permission checks happen in middleware,
 * before the controller (FR-043..048, SEC-008..012).
 */
class RbacTest extends BaseTestCase
{
    public function test_super_admin_can_create_university(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $name = 'RBAC Test University '.now()->timestamp;

        $response = $this->withToken($token)->postJson('/api/universities', [
            'university_name' => $name,
        ]);

        $response->assertStatus(201)->assertJsonPath('success', true);

        University::where('university_name', $name)->delete();
    }

    /**
     * University creation is system-level (SUPER ADMIN REQUIREMENT §1, §4):
     * a university-scoped admin must be rejected by the backend.
     */
    public function test_university_admin_cannot_create_university(): void
    {
        $token = $this->login('admin', 'admin123');

        $this->withToken($token)->postJson('/api/universities', [
            'university_name' => 'Forbidden University '.now()->timestamp,
        ])->assertStatus(403)
            ->assertJsonPath('success', false);
    }

    public function test_teacher_cannot_create_university(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->postJson('/api/universities', [
            'university_name' => 'Forbidden University '.now()->timestamp,
        ])->assertStatus(403)
            ->assertJsonPath('success', false);
    }

    /**
     * Assigning the University System Admin role requires the
     * university.manage-admin permission (Super Admin only).
     */
    public function test_only_super_admin_can_assign_university_system_admin_role(): void
    {
        $adminToken = $this->login('admin', 'admin123');
        $superToken = $this->login('superadmin', 'admin123');

        $user = \App\Models\User::create([
            'username'      => 'role_assign_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            $role = \App\Models\Role::where('role_name', 'University System Admin')->first();

            $this->withToken($adminToken)->postJson('/api/users/'.$user->user_id.'/roles', [
                'role_id' => $role->role_id,
            ])->assertStatus(403);

            // Laravel's test application shares auth guard instances between
            // requests (see AuthTest) — forget the cached guard so the next
            // request authenticates as the Super Admin.
            app('auth')->forgetGuards();

            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/roles', [
                'role_id' => $role->role_id,
            ])->assertOk();
        } finally {
            $user->delete();
        }
    }

    /**
     * A user can be created together with its roles via role_ids — the
     * creator no longer has to remember to assign roles afterwards.
     *
     * Department Admin rather than Supervisor Teacher: the teacher scope is
     * only meaningful once the account is linked to a supervisor record
     * (SEC-019), which that role requires at creation time.
     */
    public function test_create_user_with_role_ids_assigns_roles(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $username = 'create_with_roles_'.now()->timestamp;
        $role = \App\Models\Role::where('role_name', 'Department Admin')->first();

        try {
            $response = $this->withToken($token)->postJson('/api/users', [
                'username' => $username,
                'password' => 'password123',
                'email'    => null,
                'role_ids' => [$role->role_id],
            ]);

            $response->assertStatus(201);
            $id = $response->json('data.id');

            $this->withToken($token)->getJson('/api/users/'.$id)
                ->assertOk()
                ->assertJsonPath('data.roles', [$role->role_name]);
        } finally {
            \App\Models\User::where('username', $username)->delete();
        }
    }

    /**
     * Administrator roles cannot be smuggled in through role_ids at creation
     * time — only a Super Admin may grant them (SUPER ADMIN REQUIREMENT §1).
     */
    public function test_non_super_admin_cannot_create_user_with_admin_role(): void
    {
        $token = $this->login('admin', 'admin123');
        $username = 'forbidden_admin_create_'.now()->timestamp;
        $role = \App\Models\Role::where('role_name', 'University System Admin')->first();

        try {
            $this->withToken($token)->postJson('/api/users', [
                'username' => $username,
                'password' => 'password123',
                'role_ids' => [$role->role_id],
            ])->assertStatus(403);
        } finally {
            \App\Models\User::where('username', $username)->delete();
        }
    }

    /**
     * The Super Admin has system scope: universities outside any
     * user_organizations row are visible.
     */
    public function test_super_admin_sees_all_universities(): void
    {
        $token = $this->login('superadmin', 'admin123');

        $this->withToken($token)->getJson('/api/universities')
            ->assertOk()
            ->assertJsonPath('success', true);
    }

    public function test_teacher_cannot_manage_users(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->getJson('/api/users')->assertStatus(403);
    }

    public function test_admin_can_list_users(): void
    {
        $token = $this->login('admin', 'admin123');

        $this->withToken($token)->getJson('/api/users')->assertOk();
    }

    /**
     * Administrator accounts (Super Admin / University System Admin /
     * University Admin) are managed by the Super Admin alone: a university-
     * scoped admin's user list must not expose other admins — they may
     * still see themselves and regular users. The Super Admin sees everyone.
     */
    public function test_university_admin_does_not_see_other_admins_in_user_list(): void
    {
        $token = $this->login('admin', 'admin123');

        $usernames = collect($this->withToken($token)->getJson('/api/users')->json('data.data'))
            ->pluck('username')->all();

        $this->assertContains('admin', $usernames);         // themself
        $this->assertContains('teacher01', $usernames);     // regular user in scope
        $this->assertNotContains('superadmin', $usernames); // other admin hidden

        app('auth')->forgetGuards();
        $superToken = $this->login('superadmin', 'admin123');
        $superUsernames = collect($this->withToken($superToken)->getJson('/api/users')->json('data.data'))
            ->pluck('username')->all();
        $this->assertContains('admin', $superUsernames);
        $this->assertContains('superadmin', $superUsernames);
    }

    /**
     * A user whose last organizational scope row was removed (or who was
     * created without one) matches no scope predicate, so they would silently
     * drop out of every scoped admin's list and become reachable only by the
     * Super Admin. They must stay visible and manageable so the scope can be
     * re-assigned.
     */
    public function test_scoped_admin_sees_and_can_manage_unscoped_user(): void
    {
        $token = $this->login('admin', 'admin123');

        $unscoped = \App\Models\User::create([
            'username'      => 'unscoped_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            $usernames = collect($this->withToken($token)->getJson('/api/users?per_page=1000')->json('data.data'))
                ->pluck('username')->all();
            $this->assertContains($unscoped->username, $usernames);

            $this->withToken($token)->getJson('/api/users/'.$unscoped->user_id)->assertOk();
            $this->withToken($token)->putJson('/api/users/'.$unscoped->user_id, [
                'status' => 'inactive',
            ])->assertOk();
        } finally {
            $unscoped->delete();
        }
    }

    /**
     * The unassigned fallback must not expose administrator accounts: an
     * unscoped user holding an admin role stays hidden from — and
     * unmanageable by — a university-scoped admin (SUPER ADMIN REQUIREMENT §1).
     */
    public function test_scoped_admin_does_not_see_unscoped_admin_account(): void
    {
        $token = $this->login('admin', 'admin123');

        $unscopedAdmin = \App\Models\User::create([
            'username'      => 'unscoped_admin_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);
        $role = \App\Models\Role::where('role_name', 'University Admin')->first();
        $unscopedAdmin->roles()->attach($role->role_id);

        try {
            $usernames = collect($this->withToken($token)->getJson('/api/users?per_page=1000')->json('data.data'))
                ->pluck('username')->all();
            $this->assertNotContains($unscopedAdmin->username, $usernames);

            $this->withToken($token)->getJson('/api/users/'.$unscopedAdmin->user_id)
                ->assertStatus(403);
        } finally {
            $unscopedAdmin->delete();
        }
    }

    /**
     * A University Admin with NO organizational scope rows sees only themself
     * in the user list. Without scope rows the org filter must not degrade
     * into "anyone with an org row" — that would leak users from every
     * university (empty whereHas compiles to an unconstrained EXISTS).
     */
    public function test_university_admin_without_scope_sees_only_self(): void
    {
        $admin = \App\Models\User::create([
            'username'      => 'noscope_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);
        $role = \App\Models\Role::where('role_name', 'University Admin')->first();
        $admin->roles()->attach($role->role_id);

        try {
            app('auth')->forgetGuards();
            $token = $this->login($admin->username, 'password123');
            $usernames = collect($this->withToken($token)->getJson('/api/users')->json('data.data'))
                ->pluck('username')->all();

            $this->assertSame([$admin->username], $usernames);
        } finally {
            $admin->delete();
        }
    }

    /**
     * A university-scoped admin cannot view another administrator's account
     * details — only the Super Admin (or the account itself) can.
     */
    public function test_university_admin_cannot_view_other_admin_account(): void
    {
        $second = \App\Models\User::create([
            'username'      => 'admin2_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);
        $role = \App\Models\Role::where('role_name', 'University Admin')->first();

        try {
            \App\Models\UserOrganization::create([
                'user_id'       => $second->user_id,
                'university_id' => 1,
            ]);

            app('auth')->forgetGuards();
            $superToken = $this->login('superadmin', 'admin123');
            $this->withToken($superToken)->postJson('/api/users/'.$second->user_id.'/roles', [
                'role_id' => $role->role_id,
            ])->assertOk();

            app('auth')->forgetGuards();
            $adminToken = $this->login('admin', 'admin123');
            $this->withToken($adminToken)->getJson('/api/users/'.$second->user_id)
                ->assertStatus(403);

            app('auth')->forgetGuards();
            $this->withToken($superToken)->getJson('/api/users/'.$second->user_id)
                ->assertOk();
        } finally {
            $second->delete();
        }
    }

    /**
     * Disabling a user is a security-relevant event: the audit trail must
     * record it as a distinct user.disable action (searchable), not just a
     * generic user.update.
     */
    public function test_disabling_user_logs_distinct_audit_action(): void
    {
        $target = \App\Models\User::create([
            'username'      => 'toggletest_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            app('auth')->forgetGuards();
            $token = $this->login('superadmin', 'admin123');

            $this->withToken($token)->putJson('/api/users/'.$target->user_id, [
                'status' => 'inactive',
            ])->assertOk();

            $this->assertDatabaseHas('activity_logs', [
                'user_id'   => \App\Models\User::where('username', 'superadmin')->first()->user_id,
                'action'    => 'user.disable',
            ]);
            $this->assertSame('inactive', $target->fresh()->status);
        } finally {
            $target->delete();
        }
    }

    public function test_permission_codes_are_verb_specific(): void
    {
        $token = $this->login('admin', 'admin123');

        // GET maps to university.view (allowed for the university-scoped admin).
        $this->withToken($token)->getJson('/api/universities/1')->assertOk();

        // DELETE maps to university.delete — a system-level permission
        // reserved for the Super Admin (SUPER ADMIN REQUIREMENT §4), so the
        // admin is rejected even on the seeded university.
        $this->withToken($token)->deleteJson('/api/universities/1')->assertStatus(403);
    }

    /**
     * SEC-019 + SDD §5.1: a Supervisor Teacher only accesses assigned
     * students and related records — no organization-structure pages. The
     * seed no longer grants university/faculty/department.view to role 5.
     */
    public function test_teacher_has_no_organization_structure_access(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->getJson('/api/universities')->assertStatus(403);
        $this->withToken($token)->getJson('/api/faculties')->assertStatus(403);
        $this->withToken($token)->getJson('/api/departments')->assertStatus(403);

        // The supervision workflow itself still works (assigned students and
        // related records).
        $this->withToken($token)->getJson('/api/student-programs')->assertOk();
        $this->withToken($token)->getJson('/api/proposals')->assertOk();
        $this->withToken($token)->getJson('/api/progress-reports')->assertOk();
    }

    /**
     * Regression: a degree not referenced by student programs can be deleted
     * (guards the Degree::studentPrograms relationship used for FR delete
     * protection).
     */
    public function test_admin_can_delete_unused_degree(): void
    {
        $token = $this->login('admin', 'admin123');

        $degree = Degree::create([
            'degree_name' => 'Delete Me '.now()->timestamp,
        ]);

        try {
            $this->withToken($token)->deleteJson('/api/degrees/'.$degree->degree_id)
                ->assertOk()
                ->assertJsonPath('success', true);
        } finally {
            Degree::where('degree_id', $degree->degree_id)->delete();
        }
    }

    /**
     * Changing the organizational scope of an administrator (e.g. removing
     * the university row that ties a University System Admin to their
     * university) is reserved for the Super Admin — a university-scoped
     * admin must be rejected even though the target shares their university.
     */
    public function test_only_super_admin_can_change_administrator_scope(): void
    {
        $adminToken = $this->login('admin', 'admin123');
        $superToken = $this->login('superadmin', 'admin123');

        $user = \App\Models\User::create([
            'username'      => 'uni_admin_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            $role = \App\Models\Role::where('role_name', 'University System Admin')->first();

            app('auth')->forgetGuards();
            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/roles', [
                'role_id' => $role->role_id,
            ])->assertOk();

            app('auth')->forgetGuards();
            $orgId = $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/organizations', [
                'university_id' => 1,
            ])->assertCreated()->json('data.id');

            // The university-scoped admin shares university 1 with the target
            // (canManage passes) but must not be able to un-admin them.
            app('auth')->forgetGuards();
            $this->withToken($adminToken)->deleteJson('/api/users/'.$user->user_id.'/organizations/'.$orgId)
                ->assertStatus(403)
                ->assertJsonPath('message', 'errors.only_a_super_admin_may_change_the_organizational_scope_of_an_administrator');

            app('auth')->forgetGuards();
            $this->withToken($superToken)->deleteJson('/api/users/'.$user->user_id.'/organizations/'.$orgId)
                ->assertOk();
        } finally {
            \App\Models\UserOrganization::where('user_id', $user->user_id)->delete();
            $user->delete();
        }
    }

    /**
     * No self-lockout: an administrator may not strip their own scope, so a
     * scoped admin cannot paint themselves into a corner (scopeless, and
     * unable to re-assign because storeOrganization() is Super-Admin-only
     * for admin accounts). The row survives the rejected request.
     */
    public function test_scoped_admin_cannot_remove_own_organizational_scope(): void
    {
        $scopedAdmin = \App\Models\User::create([
            'username'      => 'scoped_admin_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);
        $role = \App\Models\Role::where('role_name', 'University Admin')->first();
        $scopedAdmin->roles()->attach($role->role_id);
        $org = \App\Models\UserOrganization::create([
            'user_id'       => $scopedAdmin->user_id,
            'university_id' => 1,
        ]);

        try {
            app('auth')->forgetGuards();
            $token = $this->login($scopedAdmin->username, 'password123');

            $this->withToken($token)->deleteJson('/api/users/'.$scopedAdmin->user_id.'/organizations/'.$org->user_organization_id)
                ->assertStatus(403)
                ->assertJsonPath('message', 'errors.only_a_super_admin_may_change_the_organizational_scope_of_an_administrator');

            $this->assertDatabaseHas('user_organizations', [
                'user_organization_id' => $org->user_organization_id,
            ]);
        } finally {
            \App\Models\UserOrganization::where('user_id', $scopedAdmin->user_id)->delete();
            $scopedAdmin->delete();
        }
    }

    /**
     * Sharing one scope with a user is not enough to change their scope rows:
     * the row itself must lie inside the actor's own scope, otherwise an
     * admin sharing a department could delete or rewrite another
     * university's assignment for that user.
     */
    public function test_scoped_admin_cannot_change_scope_row_of_another_university(): void
    {
        $foreign = University::create(['university_name' => 'Foreign Scope University '.now()->timestamp]);

        $target = \App\Models\User::create([
            'username'      => 'multi_scope_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);
        $foreignRow = \App\Models\UserOrganization::create([
            'user_id'       => $target->user_id,
            'university_id' => $foreign->university_id,
        ]);
        $ownRow = \App\Models\UserOrganization::create([
            'user_id'       => $target->user_id,
            'department_id' => 1,
        ]);

        try {
            $token = $this->login('admin', 'admin123');

            // canManage passes (department 1 is in the admin's scope) but the
            // row itself belongs to another university.
            $this->withToken($token)->deleteJson('/api/users/'.$target->user_id.'/organizations/'.$foreignRow->user_organization_id)
                ->assertStatus(403)
                ->assertJsonPath('message', 'errors.access_outside_your_organizational_scope');

            $this->withToken($token)->putJson('/api/users/'.$target->user_id.'/organizations/'.$foreignRow->user_organization_id, [
                'university_id' => 1,
            ])->assertStatus(403);

            $this->assertDatabaseHas('user_organizations', [
                'user_organization_id' => $foreignRow->user_organization_id,
                'university_id'        => $foreign->university_id,
            ]);

            // The same user's in-scope row is still removable.
            $this->withToken($token)->deleteJson('/api/users/'.$target->user_id.'/organizations/'.$ownRow->user_organization_id)
                ->assertOk();
        } finally {
            \App\Models\UserOrganization::where('user_id', $target->user_id)->delete();
            $target->delete();
            $foreign->delete();
        }
    }

    /**
     * Editing an administrator account (deactivation, password reset) is
     * also reserved for the Super Admin (SUPER ADMIN REQUIREMENT §1).
     */
    public function test_only_super_admin_can_update_administrator_account(): void
    {
        $adminToken = $this->login('admin', 'admin123');
        $superToken = $this->login('superadmin', 'admin123');

        $user = \App\Models\User::create([
            'username'      => 'uni_admin_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            $role = \App\Models\Role::where('role_name', 'University System Admin')->first();

            app('auth')->forgetGuards();
            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/roles', [
                'role_id' => $role->role_id,
            ])->assertOk();

            app('auth')->forgetGuards();
            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/organizations', [
                'university_id' => 1,
            ])->assertCreated();

            // University Admin shares the university scope, so canManage
            // passes — the administrator gate must still reject the edit.
            app('auth')->forgetGuards();
            $this->withToken($adminToken)->putJson('/api/users/'.$user->user_id, [
                'status' => 'inactive',
            ])->assertStatus(403)
                ->assertJsonPath('message', 'errors.only_a_super_admin_may_manage_administrator_accounts');

            app('auth')->forgetGuards();
            $this->withToken($superToken)->putJson('/api/users/'.$user->user_id, [
                'status' => 'inactive',
            ])->assertOk();
        } finally {
            \App\Models\UserOrganization::where('user_id', $user->user_id)->delete();
            $user->delete();
        }
    }

    /**
     * The University Admin (role 1) is an administrator account too: a
     * university-scoped admin may not edit another University Admin even
     * when both share the same university (SUPER ADMIN REQUIREMENT §1).
     */
    public function test_university_admin_cannot_manage_another_university_admin(): void
    {
        $adminToken = $this->login('admin', 'admin123');
        $superToken = $this->login('superadmin', 'admin123');

        $user = \App\Models\User::create([
            'username'      => 'uni_admin_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            $role = \App\Models\Role::where('role_name', 'University Admin')->first();

            app('auth')->forgetGuards();
            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/roles', [
                'role_id' => $role->role_id,
            ])->assertOk();

            app('auth')->forgetGuards();
            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/organizations', [
                'university_id' => 1,
            ])->assertCreated();

            // Both share university 1 (canManage passes), but the target is
            // an administrator account — only the Super Admin may edit it.
            app('auth')->forgetGuards();
            $this->withToken($adminToken)->putJson('/api/users/'.$user->user_id, [
                'status' => 'inactive',
            ])->assertStatus(403)
                ->assertJsonPath('message', 'errors.only_a_super_admin_may_manage_administrator_accounts');

            app('auth')->forgetGuards();
            $this->withToken($superToken)->putJson('/api/users/'.$user->user_id, [
                'status' => 'inactive',
            ])->assertOk();
        } finally {
            \App\Models\UserOrganization::where('user_id', $user->user_id)->delete();
            $user->delete();
        }
    }

    /**
     * SUPER ADMIN REQUIREMENT §2: an administrator is tied to one specific
     * university. A second university scope (or a faculty scope in place of
     * the university) must be rejected.
     */
    public function test_administrator_cannot_be_assigned_a_second_university(): void
    {
        $superToken = $this->login('superadmin', 'admin123');

        $second = University::create([
            'university_name' => 'Second University '.now()->timestamp,
            'status'          => 'active',
        ]);

        $user = \App\Models\User::create([
            'username'      => 'uni_admin_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            $role = \App\Models\Role::where('role_name', 'University System Admin')->first();

            app('auth')->forgetGuards();
            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/roles', [
                'role_id' => $role->role_id,
            ])->assertOk();

            app('auth')->forgetGuards();
            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/organizations', [
                'university_id' => 1,
            ])->assertCreated();

            app('auth')->forgetGuards();
            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/organizations', [
                'university_id' => $second->university_id,
            ])->assertStatus(422)
                ->assertJsonPath('message', 'errors.an_administrator_can_be_assigned_to_only_one_university');

            // A faculty-level scope may not replace the university scope.
            app('auth')->forgetGuards();
            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/organizations', [
                'faculty_id' => 1,
            ])->assertStatus(422)
                ->assertJsonPath('message', 'errors.administrator_accounts_must_be_assigned_a_university_scope');
        } finally {
            \App\Models\UserOrganization::where('user_id', $user->user_id)->delete();
            $user->delete();
            $second->delete();
        }
    }

    /**
     * System scope comes from the system.admin permission (not the role
     * name): a university-scoped admin must never see another university.
     */
    public function test_university_admin_does_not_see_other_universities(): void
    {
        $adminToken = $this->login('admin', 'admin123');
        $superToken = $this->login('superadmin', 'admin123');

        $second = University::create([
            'university_name' => 'Other University '.now()->timestamp,
            'status'          => 'active',
        ]);

        try {
            app('auth')->forgetGuards();
            $superIds = collect($this->withToken($superToken)->getJson('/api/universities')->json('data.data'))
                ->pluck('university_id')->all();
            $this->assertContains($second->university_id, $superIds);

            app('auth')->forgetGuards();
            $adminIds = collect($this->withToken($adminToken)->getJson('/api/universities')->json('data.data'))
                ->pluck('university_id')->all();
            $this->assertContains(1, $adminIds);
            $this->assertNotContains($second->university_id, $adminIds);
        } finally {
            $second->delete();
        }
    }

    /**
     * Admin force-sign-out (DELETE /users/{user}/tokens): revokes every
     * Sanctum token the target holds. The victim's next request gets 401,
     * the actor keeps working, and the action is audit-logged.
     */
    public function test_force_sign_out_revokes_target_tokens_only(): void
    {
        $target = \App\Models\User::create([
            'username'      => 'signout_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            app('auth')->forgetGuards();
            $targetToken = $this->postJson('/api/auth/login', [
                'username' => $target->username,
                'password' => 'password123',
            ])->assertOk()->json('data.token');
            $this->withToken($targetToken)->getJson('/api/auth/me')->assertOk();

            app('auth')->forgetGuards();
            $superToken = $this->login('superadmin', 'admin123');

            $this->withToken($superToken)
                ->deleteJson('/api/users/'.$target->user_id.'/tokens')
                ->assertOk()
                ->assertJsonPath('data.revoked', 1);

            app('auth')->forgetGuards();
            $this->withToken($targetToken)->getJson('/api/auth/me')->assertStatus(401);
            $this->withToken($superToken)->getJson('/api/auth/me')->assertOk();

            $this->assertDatabaseHas('activity_logs', [
                'action' => 'user.force-sign-out',
            ]);
        } finally {
            $target->delete();
        }
    }

    /**
     * Force-sign-out cannot be used to sign out your own account (use the
     * normal logout), and regular users cannot hit it at all (route
     * requires permission:user.update).
     */
    public function test_force_sign_out_rejects_self_and_requires_user_update_permission(): void
    {
        app('auth')->forgetGuards();
        $super = $this->postJson('/api/auth/login', [
            'username' => 'superadmin',
            'password' => 'admin123',
        ])->assertOk();
        $superToken = $super->json('data.token');
        $superId = $super->json('data.user.id');

        // Self — explicitly rejected with a 409.
        $this->withToken($superToken)
            ->deleteJson('/api/users/'.$superId.'/tokens')
            ->assertStatus(409)
            ->assertJsonPath('message', 'errors.you_cannot_sign_out_your_own_account');

        // A plain user without user.update gets 403 from the route middleware.
        $plain = \App\Models\User::create([
            'username'      => 'plain_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            app('auth')->forgetGuards();
            $plainToken = $this->postJson('/api/auth/login', [
                'username' => $plain->username,
                'password' => 'password123',
            ])->assertOk()->json('data.token');

            $this->withToken($plainToken)
                ->deleteJson('/api/users/'.$superId.'/tokens')
                ->assertStatus(403);
        } finally {
            $plain->delete();
        }
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
    }
}
