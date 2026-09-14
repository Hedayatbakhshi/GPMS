<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;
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
     * One active login session per user: before minting the new token, every
     * previous 'gpms-api' login token of the account is revoked. The
     * revoke + create critical section is serialized by taking a row lock on
     * the user record — two near-simultaneous logins cannot both pass the
     * delete step and leave two valid tokens; the second login waits for the
     * first to commit, then deletes the first login's token before creating
     * its own, so exactly one token survives. Tokens with other names (e.g.
     * future API-integration tokens) are deliberately left untouched.
     *
     * @return array{0: User, 1: string} [user, plain-text token]
     */
    public function login(string $username, string $password): array
    {
        $user = $this->attempt($username, $password);

        $user->forceFill(['last_login_at' => now()])->save();

        ActivityLogger::log($user, 'auth.login', null, "User {$user->username} logged in");

        $expiresAt = now()->addMinutes((int) config('auth.token_expiry_minutes', 60));

        // The closure must return the PLAIN-TEXT token string — createToken()
        // returns a PersonalAccessToken model whose plainTextToken property is
        // the string the frontend stores. Returning anything else would break
        // every client.
        $plainToken = DB::transaction(function () use ($user, $expiresAt): string {
            User::query()->whereKey($user->getKey())->lockForUpdate()->first();

            $user->tokens()->where('name', 'gpms-api')->delete();

            return $user->createToken('gpms-api', ['*'], $expiresAt)->plainTextToken;
        });

        return [$user, $plainToken];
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
