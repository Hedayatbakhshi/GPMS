<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Middleware\TrustProxies;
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
        $this->guardProductionConfiguration();
        $this->configureTrustedProxies();

        // Brute-force protection (SEC): the login limiter is keyed by both
        // username and origin IP so credential stuffing from a single IP is
        // throttled without locking out every user behind a shared NAT. The
        // default is 5 attempts/minute/IP — tune via config/security.php.
        RateLimiter::for('login', function (Request $request) {
            $key = ($request->input('username') ?: 'guest').'|'.$request->ip();

            return Limit::perMinute((int) config('security.throttle.login_per_minute', 5))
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
        // must accommodate parallel page loads. Default 600/minute.
        RateLimiter::for('api', function (Request $request) {
            $key = $request->user()?->user_id ?? $request->ip();

            return Limit::perMinute((int) config('security.throttle.api_per_minute', 600))
                ->by((string) $key);
        });

        // Share-link limiter (SEC): the public /share/proposals/{id}/{type}
        // endpoint is signature-gated but unauthenticated, so without a
        // throttle it would be a free oracle for guessing valid URLs. Per-IP
        // ceiling keeps normal one-click sharing (a handful of requests)
        // unaffected while blunting automated enumeration. Default 30/min.
        RateLimiter::for('share', function (Request $request) {
            return Limit::perMinute((int) config('security.throttle.share_per_minute', 30))
                ->by('share|'.$request->ip())
                ->response(function () {
                    return response()->json([
                        'success' => false,
                        'message' => __('Too many requests. Please try again later.'),
                        'errors'  => [],
                    ], 429);
                });
        });
    }

    /**
     * Trust the configured reverse proxy IPs/CIDRs (SEC), so the origin IP
     * recorded in the audit trail and used for rate limiting is the real
     * client, not the proxy. Configured from config/security.php
     * (TRUSTED_PROXIES, empty by default) and applied here rather than in
     * bootstrap/app.php's withMiddleware(): that callback runs while the
     * kernel is being resolved, BEFORE the configuration is bootstrapped, so
     * reading config()/env() there would always see nothing.
     *
     * Only X-Forwarded-For (client IP) and X-Forwarded-Proto (scheme, used
     * for HSTS) are honored. The Host header is not taken from the proxy —
     * Nginx already forwards the real one — so a forwarded host can never
     * override it.
     */
    private function configureTrustedProxies(): void
    {
        $proxies = array_values(array_filter(
            array_map('trim', explode(',', (string) config('security.trusted_proxies', ''))),
            fn (string $proxy) => $proxy !== '',
        ));

        if ($proxies === []) {
            return; // No proxy configured — X-Forwarded-* is ignored (default).
        }

        TrustProxies::at($proxies);
        TrustProxies::withHeaders(Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_PROTO);
    }

    /**
     * Production boot guard (SEC): refuse to serve web requests while a
     * production deployment is still running with unsafe configuration —
     * APP_DEBUG=true exposes stack traces, SQL, file paths and config in
     * error pages, and localhost CORS origins would let dev frontends call
     * a production API. Both checks read config(), so they stay correct
     * even when the configuration is cached (env() would be stale then).
     *
     * Console contexts (migrate, provision-db, schedule:work) pass through:
     * blocking them would break deployments without adding protection, since
     * nothing they print is served to a browser. Local development is never
     * affected — the guard only runs with APP_ENV=production.
     */
    private function guardProductionConfiguration(): void
    {
        if (config('app.env') !== 'production' || app()->runningInConsole()) {
            return;
        }

        if (config('app.debug')) {
            abort(500, 'Server configuration error: debug mode must be disabled in production.');
        }

        if (config('security.block_localhost_cors_in_production', true)
            && $this->corsUsesLocalhostOrigins()) {
            abort(500, 'Server configuration error: CORS_ALLOWED_ORIGINS must not contain localhost origins in production.');
        }
    }

    /**
     * True when any configured allowed CORS origin is a localhost/127.0.0.1
     * URL — the development default that must never ship to production.
     */
    private function corsUsesLocalhostOrigins(): bool
    {
        $origins = (array) config('cors.allowed_origins', []);

        foreach ($origins as $origin) {
            $host = parse_url((string) $origin, PHP_URL_HOST);

            if (in_array($host, ['localhost', '127.0.0.1', '[::1]', '::1'], true)) {
                return true;
            }
        }

        return false;
    }
}
