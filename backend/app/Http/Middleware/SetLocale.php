<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\App;
use Symfony\Component\HttpFoundation\Response;

/**
 * Localize API responses to the caller's language (English / Dari / Pashto).
 * The frontend sends its active UI language via the Accept-Language header,
 * so validation messages, business-rule errors and permission errors all
 * come back in the user's language. Anything unknown falls back to English.
 */
class SetLocale
{
    private const SUPPORTED = ['en' => 'en', 'fa' => 'fa', 'ps' => 'ps'];

    public function handle(Request $request, Closure $next): Response
    {
        $header = (string) $request->header('Accept-Language', 'en');
        $lang = strtolower(trim(explode(',', $header)[0]));

        App::setLocale(self::SUPPORTED[substr($lang, 0, 2)] ?? 'en');

        return $next($request);
    }
}
