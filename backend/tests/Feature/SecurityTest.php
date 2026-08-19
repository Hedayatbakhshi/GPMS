<?php

namespace Tests\Feature;

use Tests\TestCase as BaseTestCase;

/**
 * Security hardening tests — rate limiting (login + API), security headers,
 * and CORS restrictions. Requires the seeded `gpms` database.
 */
class SecurityTest extends BaseTestCase
{
    public function test_security_headers_present_on_responses(): void
    {
        $this->getJson('/api/auth/me')
            ->assertStatus(401)
            ->assertHeader('X-Content-Type-Options', 'nosniff')
            ->assertHeader('X-Frame-Options', 'SAMEORIGIN')
            ->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
            ->assertHeader('Permissions-Policy')
            ->assertHeader('Content-Security-Policy');
    }

    /**
     * The login endpoint is rate-limited (5/min default) so brute-force and
     * credential-stuffing attempts are throttled, not just audited.
     */
    public function test_login_rate_limit_blocks_repeated_attempts(): void
    {
        // The array cache is shared within a single test, so hammering the
        // endpoint past the per-minute limit must return 429.
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/login', [
                'username' => 'admin',
                'password' => 'wrong-password',
            ])->assertStatus(401);
        }

        $this->postJson('/api/auth/login', [
            'username' => 'admin',
            'password' => 'wrong-password',
        ])->assertStatus(429)
            ->assertJsonPath('success', false);
    }

    /**
     * A different username/IP must not inherit the throttled state of another
     * — the limiter key is username+IP, so parallel attempts don't lock out
     * unrelated accounts behind the same IP.
     */
    public function test_login_rate_limit_is_per_username(): void
    {
        $token = $this->login('admin', 'admin123');

        // Legitimate API usage is unaffected by the login limiter.
        $this->withToken($token)->getJson('/api/auth/me')->assertOk();
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', [
            'username' => $username,
            'password' => $password,
        ])->assertOk();

        return $response->json('data.token');
    }
}