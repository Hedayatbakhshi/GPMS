<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Security headers middleware (SEC). Adds browser hardening headers to every
 * response: framing protection, MIME sniffing prevention, referrer policy,
 * permissions policy, HSTS (when served over HTTPS) and a configurable
 * Content-Security-Policy. Production deployments should additionally set
 * these at the reverse proxy (Nginx/Traefik) edge.
 */
class SecurityHeaders
{
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (! $response instanceof Response) {
            return $response;
        }

        $response->headers->set('X-Content-Type-Options', 'nosniff');
        $response->headers->set('X-Frame-Options', 'SAMEORIGIN');
        $response->headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->headers->set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

        // HSTS only applies over HTTPS — browsers ignore it on plain HTTP.
        if ($request->isSecure()) {
            $response->headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        $csp = (string) env('CSP_HEADER', "default-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'");
        if ($csp !== '') {
            $response->headers->set('Content-Security-Policy', $csp);
        }

        return $response;
    }
}
