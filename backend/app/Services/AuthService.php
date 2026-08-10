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
            throw ValidationException::withMessages([
                'username' => ['The provided credentials are incorrect.'],
            ]);
        }

        if ($user->status !== 'active') {
            throw ValidationException::withMessages([
                'username' => ['This account is inactive. Contact an administrator.'],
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

        return [$user, $user->createToken('gpms-api')->plainTextToken];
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
