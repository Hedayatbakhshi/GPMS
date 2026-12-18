<?php

use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\PostTooLargeException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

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
        // Prepend so the locale is set before ValidatePostSize/TrimStrings run;
        // PostTooLargeException is thrown there and must still be localized.
        $middleware->prepend(\App\Http\Middleware\SetLocale::class);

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

        // Framework exceptions bypass the ApiResponse envelope and reply with
        // Laravel's default English message. Render them through the same
        // { success, message, errors } envelope with __() so the Accept-Language
        // locale (SetLocale middleware) applies to these paths too.
        $render = function (int $status, string $message): JsonResponse {
            return response()->json([
                'success' => false,
                'message' => __($message),
                'errors'  => [],
            ], $status);
        };

        // 401 — expired/invalid token or guest on a protected route.
        $exceptions->render(function (AuthenticationException $e, Request $request) use ($render) {
            if ($request->is('api/*')) {
                return $render(401, 'Unauthenticated.');
            }
        });

        // 404 — route-not-found and unbound route-model bindings (the default
        // leaks the model class name, e.g. "No query results for model
        // [App\Models\Student] 999").
        $exceptions->render(function (NotFoundHttpException $e, Request $request) use ($render) {
            if ($request->is('api/*')) {
                return $render(404, 'Not found.');
            }
        });
        $exceptions->render(function (ModelNotFoundException $e, Request $request) use ($render) {
            if ($request->is('api/*')) {
                return $render(404, 'Not found.');
            }
        });

        // 405 — wrong HTTP method on an existing route.
        $exceptions->render(function (MethodNotAllowedHttpException $e, Request $request) use ($render) {
            if ($request->is('api/*')) {
                return $render(405, 'Method not allowed.');
            }
        });

        // 413 — request body exceeds PHP's post_max_size.
        $exceptions->render(function (PostTooLargeException $e, Request $request) use ($render) {
            if ($request->is('api/*')) {
                return $render(413, 'The POST data is too large.');
            }
        });
    })->create();
