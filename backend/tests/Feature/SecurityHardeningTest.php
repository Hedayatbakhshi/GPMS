<?php

namespace Tests\Feature;

use App\Models\Proposal;
use App\Models\Student;
use App\Models\User;
use App\Providers\AppServiceProvider;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase as BaseTestCase;

/**
 * Security hardening regression tests (SEC):
 *   - student photo uploads: content-based validation, safe storage names
 *   - proposal share links: HMAC still enforced + rate limited
 *   - LIKE wildcard escaping in search endpoints
 *   - login throttle: window resets so legitimate users can log back in
 *   - CSP header directives
 *
 * Requires the seeded `gpms` database.
 */
class SecurityHardeningTest extends BaseTestCase
{
    /** Minimal REAL image binaries (verified with finfo: correct MIME). */
    private const FIXTURES = [
        'jpg' => '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==',
        'png' => 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'gif' => 'R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAUwAOw==',
        'webp' => 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==',
    ];

    /**
     * Build a REAL UploadedFile from raw bytes. UploadedFile::fake() files
     * derive their MIME from the client filename (Laravel testing double),
     * which would bypass the finfo content sniffing this suite exists to
     * verify — so the photo tests always go through this helper.
     */
    private function uploadFromBytes(string $bytes, string $clientName): UploadedFile
    {
        $tmp = tempnam(sys_get_temp_dir(), 'sec_upload');
        file_put_contents($tmp, $bytes);

        return new UploadedFile($tmp, $clientName, null, UPLOAD_ERR_OK, true);
    }

    // ------------------------------------------------------------------
    // 2. Student photo uploads
    // ------------------------------------------------------------------

    public function test_valid_jpeg_png_webp_gif_photos_are_stored_safely(): void
    {
        $token = $this->login('admin', 'admin123');
        $students = [];
        $paths = [];

        try {
            foreach (['jpg', 'png', 'gif', 'webp'] as $ext) {
                // Client filename is a decoy — validation and the stored
                // name must come from the file's CONTENT.
                $upload = $this->uploadFromBytes(
                    base64_decode(self::FIXTURES[$ext]),
                    "client-name.{$ext}"
                );

                $response = $this->withToken($token)->post('/api/students', [
                    'name' => "Photo Student {$ext} ".uniqid(),
                    'photo' => $upload,
                ])->assertStatus(201);

                $student = Student::findOrFail($response->json('data.id'));
                $students[] = $student;

                // A photo must be stored, with a server-generated name whose
                // extension matches the content — never the client filename.
                $this->assertNotNull($student->photo_path, "photo for {$ext} missing");
                $this->assertStringStartsWith('students/student_', $student->photo_path);
                $this->assertStringEndsWith(".{$ext}", $student->photo_path);
                $this->assertStringNotContainsString('client-name', $student->photo_path);
                $this->assertTrue(
                    Storage::disk('public')->exists($student->photo_path),
                    "photo for {$ext} missing on the public disk"
                );

                $paths[] = $student->photo_path;
            }
        } finally {
            $this->cleanupStudents($students, $paths);
        }
    }

    public function test_oversized_photo_is_rejected(): void
    {
        $token = $this->login('admin', 'admin123');

        // Real JPEG content padded past the 5 MB limit (6 MB total) —
        // finfo still detects image/jpeg, so the SIZE rule is what fires.
        $bytes = base64_decode(self::FIXTURES['jpg']).str_repeat("\0", 6 * 1024 * 1024);

        // Validation errors render as {message, errors} — assert the 422 and
        // that a field error for photo is present.
        $response = $this->withToken($token)->post('/api/students', [
            'name' => 'Too Big '.uniqid(),
            'photo' => $this->uploadFromBytes($bytes, 'big.jpg'),
        ])->assertStatus(422);

        $this->assertArrayHasKey('photo', (array) $response->json('errors'));
    }

    public function test_stored_extension_is_derived_from_content_not_client_name(): void
    {
        $token = $this->login('admin', 'admin123');
        $students = [];
        $paths = [];

        try {
            // PNG bytes under a .jpg client name: the content is a genuine,
            // allowed image, so the upload passes — but the stored name must
            // carry the CONTENT-derived extension (.png), and none of the
            // client-supplied filename may survive.
            $response = $this->withToken($token)->post('/api/students', [
                'name' => 'Mismatched '.uniqid(),
                'photo' => $this->uploadFromBytes(base64_decode(self::FIXTURES['png']), 'innocent.jpg'),
            ])->assertStatus(201);

            $student = Student::findOrFail($response->json('data.id'));
            $students[] = $student;
            $paths[] = $student->photo_path;

            $this->assertNotNull($student->photo_path);
            $this->assertStringEndsWith('.png', $student->photo_path, 'stored extension must follow content');
            $this->assertStringNotContainsString('innocent', $student->photo_path);
            $this->assertTrue(Storage::disk('public')->exists($student->photo_path));
        } finally {
            $this->cleanupStudents($students, $paths);
        }
    }

    public function test_text_content_with_image_extension_is_rejected(): void
    {
        $token = $this->login('admin', 'admin123');

        // Plain text named .jpg — content sniffing must reject it.
        $response = $this->withToken($token)->post('/api/students', [
            'name' => 'Fake Image '.uniqid(),
            'photo' => $this->uploadFromBytes('definitely not an image', 'innocent.jpg'),
        ])->assertStatus(422);

        $this->assertArrayHasKey('photo', (array) $response->json('errors'));
    }

    public function test_php_client_extension_is_rejected_outright(): void
    {
        $token = $this->login('admin', 'admin123');

        // Real JPEG bytes under a .php name: Laravel's mimes/image rules
        // block php-ish client extensions BEFORE content is even considered
        // (shouldBlockPhpUpload) — the request must be rejected with 422 and
        // nothing stored.
        $response = $this->withToken($token)->post('/api/students', [
            'name' => 'Shell Name '.uniqid(),
            'photo' => $this->uploadFromBytes(base64_decode(self::FIXTURES['jpg']), 'shell.php'),
        ])->assertStatus(422);

        $this->assertArrayHasKey('photo', (array) $response->json('errors'));
        $this->assertSame(
            0,
            Student::where('name', 'like', 'Shell Name%')->count(),
            'no student row may be created for a rejected upload'
        );
    }

    public function test_photo_update_replaces_file_and_remove_clears_it(): void
    {
        $token = $this->login('admin', 'admin123');
        $student = null;

        try {
            $student = Student::create(['name' => 'Photo Lifecycle '.uniqid()]);
            $id = $student->student_id;

            // 1. initial upload (real JPEG bytes)
            $this->withToken($token)->post("/api/students/{$id}", [
                '_method' => 'PUT',
                'photo' => $this->uploadFromBytes(base64_decode(self::FIXTURES['jpg']), 'first.jpg'),
            ])->assertOk();

            $student->refresh();
            $firstPath = $student->photo_path;
            $this->assertNotNull($firstPath);
            $this->assertTrue(Storage::disk('public')->exists($firstPath));

            // 2. replacement (real PNG bytes): old file deleted, new stored
            $this->withToken($token)->post("/api/students/{$id}", [
                '_method' => 'PUT',
                'photo' => $this->uploadFromBytes(base64_decode(self::FIXTURES['png']), 'second.png'),
            ])->assertOk();

            $student->refresh();
            $secondPath = $student->photo_path;

            $this->assertNotSame($firstPath, $secondPath);
            $this->assertStringEndsWith('.png', $secondPath);
            $this->assertFalse(Storage::disk('public')->exists($firstPath), 'old photo must be deleted on replace');
            $this->assertTrue(Storage::disk('public')->exists($secondPath));

            // 3. explicit removal clears the path AND the file
            $this->withToken($token)->putJson("/api/students/{$id}", [
                'remove_photo' => true,
            ])->assertOk();

            $student->refresh();
            $this->assertNull($student->photo_path);
            $this->assertFalse(Storage::disk('public')->exists($secondPath), 'removed photo must be deleted');
        } finally {
            $this->cleanupStudents($student ? [$student] : [], []);
        }
    }

    // ------------------------------------------------------------------
    // 5. Proposal share links (HMAC + rate limit)
    // ------------------------------------------------------------------

    public function test_share_link_download_works_and_hmac_still_enforced(): void
    {
        Storage::fake('local');
        $token = $this->login('admin', 'admin123');

        $proposal = $this->makeProposableProposal();

        try {
            // Valid link generates a signed URL…
            $share = $this->withToken($token)
                ->getJson("/api/proposals/{$proposal->proposal_id}/share/pdf")
                ->assertOk();

            $url = $share->json('data.url');
            $path = parse_url($url, PHP_URL_PATH);
            $query = parse_url($url, PHP_URL_QUERY);

            // …which downloads without authentication (signature-gated).
            $this->get($path.'?'.$query)->assertOk();

            // Tampered signature → rejected.
            parse_str($query, $params);
            $this->get($path.'?'.http_build_query([
                'expires' => $params['expires'],
                'signature' => str_repeat('0', 64),
            ]))->assertStatus(403);

            // Expired link → rejected even with a signature that would be
            // valid for the future window.
            $this->get($path.'?'.http_build_query([
                'expires' => now()->subMinute()->getTimestamp(),
                'signature' => hash_hmac('sha256', implode('|', [
                    $proposal->proposal_id, 'pdf', now()->subMinute()->getTimestamp(),
                ]), (string) config('app.key')),
            ]))->assertStatus(410);
        } finally {
            $proposal->delete();
        }
    }

    public function test_share_endpoint_is_rate_limited(): void
    {
        Storage::fake('local');
        $token = $this->login('admin', 'admin123');

        // Drop any state left by earlier tests/processes for this key.
        foreach (['share|127.0.0.1', sha1('share|127.0.0.1')] as $key) {
            RateLimiter::clear($key);
        }

        // Tighten the limiter so the test stays fast (closure reads config
        // per request).
        config(['security.throttle.share_per_minute' => 3]);

        $proposal = $this->makeProposableProposal();

        try {
            $share = $this->withToken($token)
                ->getJson("/api/proposals/{$proposal->proposal_id}/share/pdf")
                ->assertOk();
            $url = parse_url($share->json('data.url'), PHP_URL_PATH).'?'.parse_url($share->json('data.url'), PHP_URL_QUERY);

            $statuses = [];
            for ($i = 0; $i < 8; $i++) {
                $statuses[] = $this->get($url)->getStatusCode();
            }

            $this->assertContains(429, $statuses, 'share endpoint must throttle repeated hits');
            $this->assertSame(429, end($statuses), 'throttle must persist once triggered');
        } finally {
            $proposal->delete();
            foreach (['share|127.0.0.1', sha1('share|127.0.0.1')] as $key) {
                RateLimiter::clear($key);
            }
        }
    }

    // ------------------------------------------------------------------
    // 7. LIKE wildcard escaping
    // ------------------------------------------------------------------

    public function test_search_treats_percent_underscore_backslash_as_literals(): void
    {
        $token = $this->login('admin', 'admin123');
        $students = [];

        try {
            $students = [
                Student::create(['name' => 'Alice%Special']),
                Student::create(['name' => 'Bob_Under']),
                Student::create(['name' => 'Dave\Back']),
                Student::create(['name' => 'Alice Normal']),
            ];

            $namesFor = fn (string $search) => collect($this->withToken($token)
                ->getJson('/api/students?per_page=100&search='.rawurlencode($search))
                ->assertOk()
                ->json('data.data'))
                ->pluck('name')
                ->all();

            // Unescaped, '%' matches EVERY row — escaping must make it a
            // literal, so only the real match comes back.
            $pct = $namesFor('%');
            $this->assertContains('Alice%Special', $pct);
            $this->assertNotContains('Alice Normal', $pct);
            $this->assertNotContains('Bob_Under', $pct);
            $this->assertNotContains('Dave\Back', $pct);

            // '_' must be a literal underscore, not a single-char wildcard.
            $under = $namesFor('_');
            $this->assertContains('Bob_Under', $under);
            $this->assertNotContains('Alice%Special', $under);
            $this->assertNotContains('Dave\Back', $under);

            // Backslash must be searchable as a literal character.
            $back = $namesFor('Dave\Back');
            $this->assertContains('Dave\Back', $back);
            $this->assertNotContains('Alice Normal', $back);

            // Normal behavior unaffected: prefix search still works.
            $alice = $namesFor('Alice');
            $this->assertContains('Alice%Special', $alice);
            $this->assertContains('Alice Normal', $alice);
            $this->assertNotContains('Bob_Under', $alice);
        } finally {
            foreach ($students as $student) {
                $student->delete();
            }
        }
    }

    // ------------------------------------------------------------------
    // 9. Login throttle window reset
    // ------------------------------------------------------------------

    public function test_login_throttle_recovers_after_window(): void
    {
        // Unique username keeps this test's limiter key isolated from other
        // tests sharing the in-process array cache.
        $username = 'throttle_recover_'.uniqid();
        $user = User::create([
            'username' => $username,
            'password_hash' => bcrypt('correct-horse'),
            'email' => null,
            'status' => 'active',
        ]);

        try {
            // Two failed attempts reach the (lowered) limit…
            config(['security.throttle.login_per_minute' => 2]);

            $this->postJson('/api/auth/login', ['username' => $username, 'password' => 'wrong-one'])->assertStatus(401);
            $this->postJson('/api/auth/login', ['username' => $username, 'password' => 'wrong-two'])->assertStatus(401);

            // …the third attempt is throttled.
            $this->postJson('/api/auth/login', ['username' => $username, 'password' => 'correct-horse'])
                ->assertStatus(429);

            // After the window the SAME legitimate user can log in again.
            $this->travel(61)->seconds();
            $this->postJson('/api/auth/login', ['username' => $username, 'password' => 'correct-horse'])
                ->assertOk()
                ->assertJsonPath('success', true);
        } finally {
            $this->travelBack();
            $user->delete();
        }
    }

    // ------------------------------------------------------------------
    // 8. CORS production boot guard (origin detection logic)
    // ------------------------------------------------------------------

    public function test_localhost_origin_detection_for_production_guard(): void
    {
        $provider = new AppServiceProvider($this->app);
        $method = new \ReflectionMethod($provider, 'corsUsesLocalhostOrigins');
        $method->setAccessible(true);
        $detect = fn () => $method->invoke($provider);

        // Development default → detected as unsafe.
        config(['cors.allowed_origins' => ['http://localhost:5173']]);
        $this->assertTrue($detect());

        // Loopback variants are unsafe too.
        config(['cors.allowed_origins' => ['http://127.0.0.1:8000']]);
        $this->assertTrue($detect());

        // Real production origins pass.
        config(['cors.allowed_origins' => ['https://gpms.example.edu']]);
        $this->assertFalse($detect());

        // Mixed list (prod + accidental localhost) → refused.
        config(['cors.allowed_origins' => ['https://gpms.example.edu', 'http://localhost:5173']]);
        $this->assertTrue($detect());

        // Empty (misconfigured) list → not localhost-based.
        config(['cors.allowed_origins' => []]);
        $this->assertFalse($detect());
    }

    // ------------------------------------------------------------------
    // 6. CSP header
    // ------------------------------------------------------------------

    public function test_csp_header_carries_expected_directives(): void
    {
        // The middleware reads config('security.csp_header') — set it here so
        // the test is deterministic regardless of the developer's local
        // .env CSP_HEADER value.
        config(['security.csp_header' => "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'"]);

        $csp = $this->getJson('/api/auth/me')->assertStatus(401)->headers->get('Content-Security-Policy');

        $this->assertStringContainsString("default-src 'self'", $csp);
        $this->assertStringContainsString("script-src 'self'", $csp);
        $this->assertStringContainsString('fonts.googleapis.com', $csp);
        $this->assertStringContainsString('fonts.gstatic.com', $csp);
        $this->assertStringContainsString("object-src 'none'", $csp);
        $this->assertStringContainsString("frame-ancestors 'self'", $csp);
        $this->assertStringContainsString("base-uri 'self'", $csp);

        // A local .env may still carry the previous stricter default — the
        // header must simply always be present and config-driven.
        $this->assertNotEmpty($csp);
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    /**
     * A proposal belonging to program 1 (department 1 — inside the admin's
     * university scope) with a real pdf file on the (fake) local disk, so
     * share-link flows have something to serve.
     */
    private function makeProposableProposal(): Proposal
    {
        $path = 'uploads/proposals/sec-test-'.uniqid().'.pdf';
        Storage::disk('local')->put($path, "%PDF-1.4\n% security test file\n");

        return Proposal::create([
            'student_program_id' => 1,
            'title' => 'SEC share test '.uniqid(),
            'pdf_path' => $path,
        ]);
    }

    /** @param Student[] $students */
    private function cleanupStudents(array $students, array $photoPaths): void
    {
        foreach ($photoPaths as $path) {
            Storage::disk('public')->delete($path);
        }
        foreach ($students as $student) {
            if ($student->photo_path) {
                Storage::disk('public')->delete($student->photo_path);
            }
            $student->delete();
        }
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
    }
}
