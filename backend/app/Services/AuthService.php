<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthService
{
    /**
     * Validate credentials (FR-001..007): username + password against the
     * users table, bcrypt verification, and the active-account gate (SEC-006).
     */
    public function attempt(string $username, string $password): User
    {
        $user = User::where('username', $username)->first();

        if (! $user || ! Hash::check($password, $user->password_hash)) {
            // Failed attempts are part of the audit trail (SEC-035..038) so
            // brute-force / credential-stuffing patterns are visible. The
            // acting user is unknown here — the username is kept in the
            // description and the origin IP is captured by ActivityLogger.
            ActivityLogger::log(null, 'auth.login-failed', null, "Failed login for {$username}");

            throw ValidationException::withMessages([
                'username' => [__('The provided credentials are incorrect.')],
            ]);
        }

        if ($user->status !== 'active') {
            ActivityLogger::log($user, 'auth.login-failed', null, "Login denied for {$username}: account inactive");

            throw ValidationException::withMessages([
                'username' => [__('This account is inactive. Contact an administrator.')],
            ]);
        }

        return $user;
    }

    /**
     * Login: creates a secure API token, records the login timestamp (FR-013)
     * and writes an audit entry (SEC-035..038).
     *
     * @return array{0: User, 1: string} [user, plain-text token]
     */
    public function login(string $username, string $password): array
    {
        $user = $this->attempt($username, $password);

        $user->forceFill(['last_login_at' => now()])->save();

        ActivityLogger::log($user, 'auth.login', null, "User {$user->username} logged in");

        $expiresAt = now()->addMinutes((int) config('auth.token_expiry_minutes', 60));

        return [$user, $user->createToken('gpms-api', ['*'], $expiresAt)->plainTextToken];
    }

    /**
     * Logout: revoke the current token and terminate the session (FR-009/010,
     * SEC-007/044).
     */
    public function logout(User $user): void
    {
        ActivityLogger::log($user, 'auth.logout', null, "User {$user->username} logged out");
        $user->currentAccessToken()?->delete();
    }
}
