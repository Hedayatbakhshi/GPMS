<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Brute-force protection (SEC): the login limiter is keyed by both
        // username and origin IP so credential stuffing from a single IP is
        // throttled without locking out every user behind a shared NAT. The
        // default is 5 attempts/minute/IP — tune via env if needed.
        RateLimiter::for('login', function (Request $request) {
            $key = ($request->input('username') ?: 'guest').'|'.$request->ip();

            return Limit::perMinute((int) env('LOGIN_THROTTLE_PER_MINUTE', 5))
                ->by($key)
                ->response(function () {
                    return response()->json([
                        'success' => false,
                        'message' => __('Too many login attempts. Please try again later.'),
                        'errors'  => [],
                    ], 429);
                });
        });

        // General API limiter applied to all authenticated endpoints. Each
        // page fires parallel requests (list + ref-data), so the ceiling
        // must accommodate parallel page loads. Default 300/minute.
        RateLimiter::for('api', function (Request $request) {
            $key = $request->user()?->user_id ?? $request->ip();

            return Limit::perMinute((int) env('API_THROTTLE_PER_MINUTE', 300))
                ->by((string) $key);
        });
    }
}
