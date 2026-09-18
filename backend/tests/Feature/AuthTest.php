<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\University;
use App\Models\User;
use Tests\TestCase as BaseTestCase;

/**
 * Authentication tests — Testing Strategy §5 (TC-AUTH-001..004).
 * Requires the seeded `gpms` database (Laravel migrations + database/seed.sql).
 */
class AuthTest extends BaseTestCase
{
    /**
     * TC-AUTH-001: valid credentials log in and return token, roles, permissions.
     */
    public function test_valid_login_returns_token_roles_and_permissions(): void
    {
        $response = $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'admin123',
        ]);

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.user.username', 'admin')
            ->assertJsonStructure(['data' => ['token', 'roles', 'permissions']]);

        $this->assertContains('University Admin', $response->json('data.roles'));
        $this->assertContains('student.view', $response->json('data.permissions'));
        // System-level permissions — including the system scope marker — are
        // reserved for the Super Admin, never granted to university-scoped
        // admins.
        $this->assertNotContains('university.create', $response->json('data.permissions'));
        $this->assertNotContains('system.admin', $response->json('data.permissions'));

        $super = $this->postJson('/api/auth/login', [
            'username' => 'superadmin',
            'password' => 'admin123',
        ])->assertOk();

        $this->assertContains('Super Admin', $super->json('data.roles'));
        $this->assertContains('university.create', $super->json('data.permissions'));
        $this->assertContains('university.manage-admin', $super->json('data.permissions'));
        $this->assertContains('system.admin', $super->json('data.permissions'));
    }

    /**
     * The login payload carries the caller's organizational scope so the UI
     * can show an administrator which university they belong to. The Super
     * Admin has system scope and therefore no organization row.
     */
    public function test_login_returns_organization_scope(): void
    {
        // The seeded admin scopes to university 1, but its name may have been
        // edited in the dev database — assert against the live row, not a
        // hardcoded seed value.
        $universityName = University::findOrFail(1)->university_name;

        $admin = $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'admin123',
        ])->assertOk();

        $this->assertSame('university', $admin->json('data.organization.level'));
        $this->assertSame(1, $admin->json('data.organization.id'));
        $this->assertSame($universityName, $admin->json('data.organization.name'));

        // /auth/me carries the same scope so a restored session still shows it.
        $this->withToken($admin->json('data.token'))->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('data.organization.name', $universityName);

        $super = $this->postJson('/api/auth/login', [
            'username' => 'superadmin',
            'password' => 'admin123',
        ])->assertOk();

        $this->assertNull($super->json('data.organization'));
    }

    /**
     * TC-AUTH-002: invalid password is rejected.
     */
    public function test_invalid_password_is_rejected(): void
    {
        $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'wrong-password',
        ])->assertStatus(401)
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'errors.invalid_credentials');
    }

    /**
     * No enumeration: inactive account + WRONG password must look exactly
     * like a bad login — 401 invalid_credentials, never account_inactive.
     */
    public function test_inactive_user_with_wrong_password_returns_invalid_credentials(): void
    {
        $user = User::create([
            'username' => 'inactive_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email' => null,
            'status' => 'inactive',
        ]);

        try {
            $this->postJson('/api/auth/login', [
                'username' => $user->username,
                'password' => 'definitely-wrong',
            ])->assertStatus(401)
                ->assertJsonPath('success', false)
                ->assertJsonPath('message', 'errors.invalid_credentials');
        } finally {
            $user->delete();
        }
    }

    /**
     * Unknown username must also return the generic message — no enumeration.
     */
    public function test_unknown_user_returns_invalid_credentials(): void
    {
        $this->postJson('/api/auth/login', [
            'username' => 'no_such_user_'.now()->timestamp,
            'password' => 'whatever123',
        ])->assertStatus(401)
            ->assertJsonPath('message', 'errors.invalid_credentials');
    }

    /**
     * Failed login attempts are part of the audit trail (SEC-035..038) so
     * brute-force / credential-stuffing patterns are visible. The actor is
     * unknown (user_id null); the attempted username and origin IP are kept.
     */
    public function test_failed_login_is_audited(): void
    {
        $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'definitely-wrong',
        ])->assertStatus(401);

        $entry = ActivityLog::query()
            ->where('action', 'auth.login-failed')
            ->orderByDesc('log_id')
            ->first();

        $this->assertNotNull($entry, 'Failed login must be recorded in the audit trail');
        $this->assertNull($entry->user_id);
        $this->assertStringContainsString('admin', $entry->description);
        $this->assertNotNull($entry->ip_address);
    }

    /**
     * Denying an inactive account is also audited, tied to the account.
     */
    public function test_inactive_login_denial_is_audited(): void
    {
        $user = User::create([
            'username' => 'inactive_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email' => null,
            'status' => 'inactive',
        ]);

        try {
            $this->postJson('/api/auth/login', [
                'username' => $user->username,
                'password' => 'password123',
            ])->assertStatus(403)
                ->assertJsonPath('success', false)
                ->assertJsonPath('message', 'errors.account_inactive');

            $entry = ActivityLog::query()
                ->where('action', 'auth.login-failed')
                ->where('user_id', $user->user_id)
                ->orderByDesc('log_id')
                ->first();

            $this->assertNotNull($entry);
            $this->assertStringContainsString('inactive', $entry->description);
        } finally {
            $user->delete();
        }
    }

    /**
     * TC-AUTH-003: inactive users are denied access (SEC-006).
     */
    public function test_inactive_user_cannot_login(): void
    {
        $user = User::create([
            'username' => 'inactive_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email' => null,
            'status' => 'inactive',
        ]);

        try {
            $this->postJson('/api/auth/login', [
                'username' => $user->username,
                'password' => 'password123',
            ])->assertStatus(403)
                ->assertJsonPath('success', false)
                ->assertJsonPath('message', 'errors.account_inactive');
        } finally {
            $user->delete();
        }
    }

    /**
     * Inactive detection is locale-independent: a Dari login must still
     * get errors.account_inactive, not invalid_credentials.
     */
    public function test_inactive_login_in_dari_returns_account_inactive(): void
    {
        $user = User::create([
            'username' => 'inactive_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email' => null,
            'status' => 'inactive',
        ]);

        try {
            $this->postJson('/api/auth/login', [
                'username' => $user->username,
                'password' => 'password123',
            ], ['Accept-Language' => 'fa'])->assertStatus(403)
                ->assertJsonPath('message', 'errors.account_inactive');
        } finally {
            $user->delete();
        }
    }

    /**
     * TC-AUTH-004: logout terminates the session (token is revoked).
     *
     * Note: Laravel's test application shares auth guard instances between
     * requests, so the guard caches the authenticated user from the logout
     * request. We reset the guard cache to simulate real per-request
     * processes — in production each HTTP request is a fresh process.
     */
    public function test_logout_revokes_token(): void
    {
        $login = $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'admin123',
        ])->assertOk();

        $token = $login->json('data.token');

        $this->withToken($token)->postJson('/api/auth/logout')->assertOk();

        app('auth')->forgetGuards(); // simulate a fresh request process

        // The revoked token must no longer work.
        $this->withToken($token)->getJson('/api/auth/me')->assertStatus(401);
    }

    /**
     * One active login session per user: a second successful login revokes
     * the account's previous 'gpms-api' token. Token A (first login) dies,
     * token B (second login) keeps working. Other named tokens are preserved
     * — only the login token type is rotated.
     */
    public function test_new_login_revokes_previous_gpms_token(): void
    {
        $user = User::where('username', 'admin')->firstOrFail();

        $first = $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'admin123',
        ])->assertOk();
        $tokenA = $first->json('data.token');

        // A non-login token (different name) must survive the re-login.
        $integrationToken = $user->createToken('integration', ['*']);

        $second = $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'admin123',
        ])->assertOk();
        $tokenB = $second->json('data.token');

        $this->assertNotSame($tokenA, $tokenB);

        app('auth')->forgetGuards(); // simulate a fresh request process

        // Token A was revoked by the second login.
        $this->withToken($tokenA)->getJson('/api/auth/me')->assertStatus(401);

        // Token B is the single surviving login token.
        $this->withToken($tokenB)->getJson('/api/auth/me')->assertOk();

        // The differently-named token was untouched by the re-login.
        $this->withToken($integrationToken->plainTextToken)
            ->getJson('/api/auth/me')->assertOk();
    }

    /**
     * Normal logout is unaffected by the one-session rule: logging out with
     * the current login token (B) revokes it and only it.
     */
    public function test_logout_still_works_after_relogin(): void
    {
        $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'admin123',
        ])->assertOk();

        $second = $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'admin123',
        ])->assertOk();
        $tokenB = $second->json('data.token');

        $this->withToken($tokenB)->postJson('/api/auth/logout')->assertOk();

        app('auth')->forgetGuards(); // simulate a fresh request process

        $this->withToken($tokenB)->getJson('/api/auth/me')->assertStatus(401);
    }

    /**
     * Unauthenticated requests to protected endpoints are rejected (FR-011/012).
     */
    public function test_unauthenticated_request_is_denied(): void
    {
        $this->getJson('/api/universities')->assertStatus(401);
        $this->getJson('/api/auth/me')->assertStatus(401);
    }

    /**
     * SEC-044: an active session must not expire at the fixed TTL — the
     * expiry window slides forward on every authenticated request.
     */
    public function test_active_token_expiry_slides_forward(): void
    {
        $login = $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'admin123',
        ])->assertOk();

        $token = $login->json('data.token');
        $accessToken = User::where('username', 'admin')->firstOrFail()->tokens()->latest('id')->first();
        $this->assertNotNull($accessToken);

        // Simulate a session close to expiry (5 minutes left).
        $accessToken->forceFill(['expires_at' => now()->addMinutes(5)])->save();

        // An authenticated call renews the window…
        $this->withToken($token)->getJson('/api/auth/me')->assertOk();

        $accessToken->refresh();
        $this->assertTrue(
            $accessToken->expires_at->greaterThan(now()->addMinutes(30)),
            'Token expiry was not extended by the request'
        );
    }
}
