<?php

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
        apiPrefix: 'api',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'permission' => \App\Http\Middleware\CheckPermission::class,
            'scope'      => \App\Http\Middleware\CheckOrganizationScope::class,
            'auth.extend' => \App\Http\Middleware\ExtendTokenExpiry::class,
        ]);

        // Localize API responses from the caller's Accept-Language header.
        $middleware->append(\App\Http\Middleware\SetLocale::class);

        // Browser security headers on every response (SEC).
        $middleware->append(\App\Http\Middleware\SecurityHeaders::class);

        // API requests expecting JSON still get a 401 JSON response; plain
        // browser requests are redirected to the frontend login page.
        $middleware->redirectGuestsTo('/login');
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*'),
        );
    })->create();
