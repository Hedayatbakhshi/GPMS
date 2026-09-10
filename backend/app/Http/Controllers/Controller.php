<?php

namespace App\Http\Controllers;

/**
 * SEC: LIKE wildcard escaping helper.
 *
 * User-supplied search terms are interpolated into SQL LIKE patterns
 * ("%{$term}%"). Laravel parameter-binds the resulting string, so this can
 * never become SQL injection — but %, _ and \ inside the term would still
 * act as wildcards, letting a search for "%" match every row (information
 * disclosure through match/no-match timing) and breaking exact-character
 * searches. escapeLike() turns those characters into literals before the
 * pattern is built. Controllers wrap every LIKE comparison with it.
 */
abstract class Controller
{
    /**
     * Escape MySQL/MariaDB LIKE wildcards in a user-supplied search term.
     *
     * Order matters: backslashes must be escaped first so the escape
     * sequences written for % and _ are not double-escaped. The result is
     * safe to interpolate into a LIKE pattern on MySQL/MariaDB (both treat
     * backslash as the default LIKE escape character), and the pattern is
     * still passed through the query builder's parameter binding.
     */
    protected function escapeLike(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }
}
