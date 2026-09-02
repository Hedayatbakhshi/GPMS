<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sliding token expiry (SEC-044): every authenticated request pushes the
 * token's expiry forward to now + token_expiry_minutes, so an actively used
 * session never dies at the original TTL — only genuinely idle sessions
 * expire. To limit database writes the expiry is only renewed once the token
 * has less than half of its window left (≤ 2 updates per TTL).
 */
class ExtendTokenExpiry
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        $user = $request->user();
        $token = $user?->currentAccessToken();

        if ($token === null || $token->expires_at === null || $token->expires_at->isPast()) {
            return $response;
        }

        $ttlSeconds = (int) config('auth.token_expiry_minutes', 60) * 60;
        $remainingSeconds = $token->expires_at->diffInSeconds(now());

        if ($remainingSeconds >= $ttlSeconds / 2) {
            return $response;
        }

        // Conditional update: if this request revoked the token (logout ran in
        // the controller) the row is gone and nothing must be re-inserted.
        \Laravel\Sanctum\PersonalAccessToken::query()
            ->whereKey($token->getKey())
            ->update(['expires_at' => now()->addSeconds($ttlSeconds)]);

        return $response;
    }
}
