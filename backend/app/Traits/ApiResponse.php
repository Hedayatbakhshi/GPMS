<?php

namespace App\Traits;

use Illuminate\Http\JsonResponse;

/**
 * Standard GPMS API response envelope (API Design Specification §2):
 *
 *  Success: { "success": true,  "message": "...", "data": {...} }
 *  Failed : { "success": false, "message": "...", "errors": [...] }
 */
trait ApiResponse
{
    protected function success(mixed $data = [], string $message = 'Operation completed successfully', int $status = 200): JsonResponse
    {
        return response()->json([
            'success' => true,
            'message' => $message,
            'data'    => $data,
        ], $status);
    }

    protected function error(string $message = 'Operation failed', array $errors = [], int $status = 400): JsonResponse
    {
        // Every controller message is a translation key — the English string
        // is the fallback when no lang/<locale>.json entry exists, so adding
        // a language never breaks existing call sites.
        return response()->json([
            'success' => false,
            'message' => __($message),
            'errors'  => $errors,
        ], $status);
    }
}
