<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Content-Security-Policy (SEC)
    |--------------------------------------------------------------------------
    |
    | Sent on every response by App\Http\Middleware\SecurityHeaders. Read via
    | config('security.csp_header') — never env() at runtime, which returns
    | stale/null values once the configuration is cached (production caches
    | config at boot, see docker-compose.prod.yml).
    |
    | The default matches what this app actually loads:
    |   - React/Vite bundles are same-origin ('self'); no inline <script> is
    |     used by the SPA.
    |   - Google Fonts (fonts.googleapis.com css + fonts.gstatic.com files)
    |     are loaded from index.html and Tailwind font stacks.
    |   - Student photos / downloads are same-origin; data: images are used
    |     for the favicon and inline previews.
    |   - 'unsafe-inline' styles: Tailwind injects <style> tags at runtime.
    | Overridable per environment via CSP_HEADER (empty string disables the
    | header entirely). The .env.example value documents the effective default.
    |
    */

    'csp_header' => env('CSP_HEADER', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'"),

    /*
    |--------------------------------------------------------------------------
    | Trusted reverse proxies (SEC)
    |--------------------------------------------------------------------------
    |
    | Comma-separated IPs/CIDRs of proxies whose X-Forwarded-* headers may be
    | trusted for the client IP and scheme. Behind the production Nginx
    | frontend this must list the Docker network range so the audit trail and
    | the rate limiters see the real client IP instead of the proxy's; left
    | EMPTY by default so native/dev setups (no proxy) ignore X-Forwarded-*
    | entirely. Wired in AppServiceProvider::configureTrustedProxies() —
    | read via config() so it survives config caching.
    |
    */

    'trusted_proxies' => env('TRUSTED_PROXIES', ''),

    /*
    |--------------------------------------------------------------------------
    | Production-only configuration (SEC)
    |--------------------------------------------------------------------------
    |
    | When true, AppServiceProvider's boot guard refuses web requests while
    | the CORS configuration still resolves to localhost origins — those are
    | development values that must never ship to production. Kept as a config
    | flag so the strictness can be relaxed for exotic deployments if ever
    | needed.
    |
    */

    'block_localhost_cors_in_production' => env('BLOCK_LOCALHOST_CORS_IN_PRODUCTION', true),

    /*
    |--------------------------------------------------------------------------
    | Rate limiting (SEC)
    |--------------------------------------------------------------------------
    |
    | Named limiters defined in AppServiceProvider, read via config() so the
    | values survive config caching:
    |   - login: max login attempts per minute per username+IP (brute force)
    |   - api:   general ceiling per minute per user/IP — a page load costs
    |            ~8-12 requests and React StrictMode doubles every mount
    |            fetch in dev, so keep this comfortably above that.
    |   - share: public share-link downloads per minute per IP.
    |
    */

    'throttle' => [
        'login_per_minute' => env('LOGIN_THROTTLE_PER_MINUTE', 5),
        'api_per_minute' => env('API_THROTTLE_PER_MINUTE', 600),
        'share_per_minute' => env('SHARE_THROTTLE_PER_MINUTE', 30),
    ],

];
