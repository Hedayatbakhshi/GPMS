<?php

use App\Http\Controllers\ActivityLogController;
use App\Http\Controllers\AboutController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ClassController;
use App\Http\Controllers\CommitteeController;
use App\Http\Controllers\CommitteeDecisionController;
use App\Http\Controllers\CommitmentDocumentController;
use App\Http\Controllers\CommitmentFormController;
use App\Http\Controllers\DefenseController;
use App\Http\Controllers\DegreeController;
use App\Http\Controllers\DepartmentController;
use App\Http\Controllers\DocumentLibraryApprovalController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\EducationalPlanController;
use App\Http\Controllers\FacultyController;
use App\Http\Controllers\FeeController;
use App\Http\Controllers\FeePaymentController;
use App\Http\Controllers\LibraryController;
use App\Http\Controllers\PermissionController;
use App\Http\Controllers\ProposalController;
use App\Http\Controllers\ReceivingDocumentController;
use App\Http\Controllers\ReferenceDataController;
use App\Http\Controllers\ResearchProgressReportController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\SemesterController;
use App\Http\Controllers\StudentController;
use App\Http\Controllers\StudentProgramController;
use App\Http\Controllers\SubjectController;
use App\Http\Controllers\SuggestionController;
use App\Http\Controllers\SupervisorTeacherController;
use App\Http\Controllers\TableOfParticipantsController;
use App\Http\Controllers\ThesisChecklistController;
use App\Http\Controllers\UniversityController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\VerificationFormController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| GPMS API Routes (API Design Specification — 06)
|--------------------------------------------------------------------------
| Request flow (spec §16): authenticate → authorize (permission middleware)
| → organizational scope (scope middleware) → validate input → execute.
| CRUD verb middleware: permission:module maps GET→view, POST→create,
| PUT/PATCH→update, DELETE→delete. Exact permissions may also be given.
*/

// ---- 4. AUTHENTICATION API ----
// Login is rate-limited per username+IP (5/min default) to blunt brute-force
// and credential-stuffing attacks (SEC-029..034).
Route::post('/auth/login', [AuthController::class, 'login'])->middleware('throttle:login')->name('auth.login');

Route::post('/auth/logout', [AuthController::class, 'logout'])->middleware(['auth:sanctum', 'auth.extend'])->name('auth.logout');
Route::get('/auth/me', [AuthController::class, 'me'])->middleware(['auth:sanctum', 'auth.extend'])->name('auth.me');
Route::post('/auth/avatar', [AuthController::class, 'avatar'])->middleware(['auth:sanctum', 'auth.extend'])->name('auth.avatar');
// Self-service password change. Re-authenticates with the current password and
// rotates it; throttle:api bounds repeated current-password guessing by an
// already-authenticated session.
Route::post('/auth/password', [AuthController::class, 'updatePassword'])->middleware(['auth:sanctum', 'auth.extend', 'throttle:api'])->name('auth.password');

// Public, signature-gated file download used by WhatsApp/native share links.
// The HMAC signature + expiry in the URL authorize access without a login.
// This route sits OUTSIDE the auth middleware group — access is purely
// signature-gated (see ProposalController::sharedDownload). SEC: it is also
// per-IP rate limited ('share' limiter) so the public endpoint cannot be
// hammered for signature/ID enumeration; the HMAC validation itself is
// unchanged.
Route::get('/share/proposals/{proposal}/{type}', [ProposalController::class, 'sharedDownload'])
    ->middleware('throttle:share');

/*
 * Authenticated group: every route below requires:
 *  1. auth:sanctum — valid Sanctum token (user must be logged in)
 *  2. throttle:api — per-IP rate limit (config/api.php → RateLimiter)
 *  3. permission:* — per-route permission check (maps HTTP verb to CRUD permission)
 *  4. scope:* — optional organizational scope check (University/Faculty/Department)
 * 
 * The permission middleware auto-maps verbs: GET→view, POST→create,
 * PUT/PATCH→update, DELETE→delete. Exact permission strings are also
 * accepted for fine-grained control.
 */
Route::middleware(['auth:sanctum', 'auth.extend', 'throttle:api'])->group(function () {

    // ---- 5. USER MANAGEMENT API ----
    Route::get('users', [UserController::class, 'index'])->middleware('permission:user.view');
    Route::post('users', [UserController::class, 'store'])->middleware('permission:user.create');
    Route::get('users/{user}', [UserController::class, 'show'])->middleware('permission:user.view');
    Route::put('users/{user}', [UserController::class, 'update'])->middleware('permission:user.update');
    Route::delete('users/{user}', [UserController::class, 'destroy'])->middleware('permission:user.delete');
    Route::post('users/{user}/roles', [UserController::class, 'assignRole'])->middleware('permission:user.update');
    Route::delete('users/{user}/roles/{role}', [UserController::class, 'removeRole'])->middleware('permission:user.update');
    Route::get('users/{user}/permissions', [UserController::class, 'permissions'])->middleware('permission:user.view');
    // Admin force-sign-out: revoke every Sanctum token the account holds.
    // Session management rides the same gate as the other account-mutating
    // actions (role assignment, org scope) — permission:user.update.
    Route::delete('users/{user}/tokens', [UserController::class, 'destroyTokens'])->middleware('permission:user.update');
    // Organizational scope assignment (SUPER ADMIN REQUIREMENT §1, §3) —
    // attaching a university/faculty/department scope to a user account.
    Route::post('users/{user}/organizations', [UserController::class, 'storeOrganization'])->middleware('permission:user.update');
    Route::put('users/{user}/organizations/{userOrganization}', [UserController::class, 'updateOrganization'])->middleware('permission:user.update');
    Route::delete('users/{user}/organizations/{userOrganization}', [UserController::class, 'destroyOrganization'])->middleware('permission:user.update');

    // ---- 6. ROLE AND PERMISSION API ----
    Route::get('roles', [RoleController::class, 'index'])->middleware('permission:role.view');
    Route::post('roles', [RoleController::class, 'store'])->middleware('permission:role.create');
    Route::get('roles/{role}', [RoleController::class, 'show'])->middleware('permission:role.view');
    Route::put('roles/{role}', [RoleController::class, 'update'])->middleware('permission:role.update');
    Route::delete('roles/{role}', [RoleController::class, 'destroy'])->middleware('permission:role.delete');
    Route::post('roles/{role}/permissions', [RoleController::class, 'assignPermission'])->middleware('permission:role.assign-permission');
    Route::delete('roles/{role}/permissions/{permission}', [RoleController::class, 'removePermission'])->middleware('permission:role.assign-permission');
    Route::get('permissions', [PermissionController::class, 'index'])->middleware('permission:permission.view');

    // ---- 7. ORGANIZATION API (FR-054..069) ----
    Route::get('universities', [UniversityController::class, 'index'])->middleware('permission:university.view');
    Route::post('universities', [UniversityController::class, 'store'])->middleware('permission:university.create');
    Route::get('universities/{university}', [UniversityController::class, 'show'])->middleware(['permission:university.view', 'scope:university']);
    Route::put('universities/{university}', [UniversityController::class, 'update'])->middleware(['permission:university.update', 'scope:university']);
    Route::delete('universities/{university}', [UniversityController::class, 'destroy'])->middleware(['permission:university.delete', 'scope:university']);
    Route::get('universities/{university}/faculties', [UniversityController::class, 'faculties'])->middleware(['permission:faculty.view', 'scope:university']);

    Route::get('faculties', [FacultyController::class, 'index'])->middleware('permission:faculty.view');
    Route::post('faculties', [FacultyController::class, 'store'])->middleware('permission:faculty.create');
    Route::get('faculties/{faculty}', [FacultyController::class, 'show'])->middleware(['permission:faculty.view', 'scope:faculty']);
    Route::put('faculties/{faculty}', [FacultyController::class, 'update'])->middleware(['permission:faculty.update', 'scope:faculty']);
    Route::delete('faculties/{faculty}', [FacultyController::class, 'destroy'])->middleware(['permission:faculty.delete', 'scope:faculty']);
    Route::get('faculties/{faculty}/departments', [FacultyController::class, 'departments'])->middleware(['permission:department.view', 'scope:faculty']);

    Route::get('departments', [DepartmentController::class, 'index'])->middleware('permission:department.view');
    Route::post('departments', [DepartmentController::class, 'store'])->middleware('permission:department.create');
    Route::get('departments/{department}', [DepartmentController::class, 'show'])->middleware(['permission:department.view', 'scope:department']);
    Route::put('departments/{department}', [DepartmentController::class, 'update'])->middleware(['permission:department.update', 'scope:department']);
    Route::delete('departments/{department}', [DepartmentController::class, 'destroy'])->middleware(['permission:department.delete', 'scope:department']);
    Route::get('departments/{department}/students', [DepartmentController::class, 'students'])->middleware(['permission:student.view', 'scope:department']);
    Route::get('departments/{department}/supervisors', [DepartmentController::class, 'supervisors'])->middleware(['permission:supervisor-teacher.view', 'scope:department']);

    // ---- 8. ACADEMIC STRUCTURE API (FR-070..085) ----
    Route::apiResource('degrees', DegreeController::class)->middleware('permission:degree');
    Route::apiResource('educational-plans', EducationalPlanController::class)
        ->only(['index', 'store', 'show', 'update'])
        ->middleware('permission:educational-plan');
    Route::apiResource('classes', ClassController::class)
        ->only(['index', 'store', 'show', 'update'])
        ->middleware('permission:class');
    Route::apiResource('semesters', SemesterController::class)
        ->only(['index', 'store', 'show'])
        ->middleware('permission:semester');
    Route::apiResource('subjects', SubjectController::class)
        ->only(['index', 'store', 'show', 'update'])
        ->middleware('permission:subject');

    // ---- 9-10. STUDENTS / SUPERVISOR TEACHERS (FR-086..104) ----
    Route::apiResource('students', StudentController::class)->middleware('permission:student');
    Route::apiResource('supervisor-teachers', SupervisorTeacherController::class)->middleware('permission:supervisor-teacher');
    Route::get('supervisor-teachers/{supervisor_teacher}/students', [SupervisorTeacherController::class, 'students'])
        ->middleware('permission:student.view');

    // ---- 11. RESEARCH WORKFLOW API (FR-091..128) ----
    Route::apiResource('student-programs', StudentProgramController::class)->middleware('permission:student-program');
    Route::get('suggestion-forms', [SuggestionController::class, 'index'])->middleware('permission:suggestion.view');
    Route::post('suggestion-forms', [SuggestionController::class, 'store'])->middleware('permission:suggestion.create');
    Route::get('suggestion-forms/{suggestion_form}', [SuggestionController::class, 'show'])->middleware('permission:suggestion.view');
    Route::put('suggestion-forms/{suggestion_form}', [SuggestionController::class, 'update'])->middleware('permission:suggestion.update');
    Route::delete('suggestion-forms/{suggestion_form}', [SuggestionController::class, 'destroy'])->middleware('permission:suggestion.update');
    Route::get('suggested-topics', [SuggestionController::class, 'topics'])->middleware('permission:suggestion.view');
    Route::apiResource('committees', CommitteeController::class)->middleware('permission:committee');
    Route::get('committees/{committee}/members', [CommitteeController::class, 'members'])->middleware('permission:committee.view');
    Route::post('committees/{committee}/members', [CommitteeController::class, 'storeMember'])->middleware('permission:committee.update');
    Route::delete('committees/{committee}/members/{committeeMember}', [CommitteeController::class, 'destroyMember'])->middleware('permission:committee.update');
    Route::get('committees/{committee}/opinions', [CommitteeController::class, 'opinions'])->middleware('permission:committee.view');
    Route::post('committees/{committee}/opinions', [CommitteeController::class, 'storeOpinion'])->middleware('permission:committee.update');
    Route::get('committee-decisions', [CommitteeDecisionController::class, 'index'])->middleware('permission:committee.view');
    Route::post('committee-decisions', [CommitteeDecisionController::class, 'store'])->middleware('permission:committee.update');
    Route::get('committee-decisions/{committeeDecision}', [CommitteeDecisionController::class, 'show'])->middleware('permission:committee.view');
    Route::put('committee-decisions/{committeeDecision}', [CommitteeDecisionController::class, 'update'])->middleware('permission:committee.update');
    Route::delete('committee-decisions/{committeeDecision}', [CommitteeDecisionController::class, 'destroy'])->middleware('permission:committee.update');
    Route::get('proposals', [ProposalController::class, 'index'])->middleware('permission:proposal.view');
    Route::post('proposals', [ProposalController::class, 'store'])->middleware('permission:proposal.create');
    Route::post('proposals/upload', [ProposalController::class, 'upload'])->middleware('permission:proposal.create');
    Route::get('proposals/{proposal}', [ProposalController::class, 'show'])->middleware('permission:proposal.view');
    Route::get('proposals/{proposal}/download/{type}', [ProposalController::class, 'download'])->middleware('permission:proposal.view');
    Route::get('proposals/{proposal}/share/{type}', [ProposalController::class, 'share'])->middleware('permission:proposal.view');
    Route::put('proposals/{proposal}', [ProposalController::class, 'update'])->middleware('permission:proposal.update');
    Route::get('progress-reports', [ResearchProgressReportController::class, 'index'])->middleware('permission:progress-report.view');
    Route::post('progress-reports', [ResearchProgressReportController::class, 'store'])->middleware('permission:progress-report.create');
    Route::get('progress-reports/{researchProgressReport}', [ResearchProgressReportController::class, 'show'])->middleware('permission:progress-report.view');
    Route::put('progress-reports/{researchProgressReport}', [ResearchProgressReportController::class, 'update'])->middleware('permission:progress-report.update');

    // ---- 12. DEFENSE MANAGEMENT API (FR-129..161, FR-203..209) ----
    Route::get('verification-forms', [VerificationFormController::class, 'index'])->middleware('permission:verification.view');
    Route::post('verification-forms', [VerificationFormController::class, 'store'])->middleware('permission:verification.create');
    Route::get('verification-forms/{verificationForm}', [VerificationFormController::class, 'show'])->middleware('permission:verification.view');
    Route::put('verification-forms/{verificationForm}', [VerificationFormController::class, 'update'])->middleware('permission:verification.update');
    Route::get('verification-forms/{verificationForm}/referees', [VerificationFormController::class, 'referees'])->middleware('permission:verification.view');

    // ---- 11b. DECLARATION OF COMMITMENT (تعهد نامه) ----
    Route::get('commitment-forms', [CommitmentFormController::class, 'index'])->middleware('permission:commitment.view');
    Route::post('commitment-forms', [CommitmentFormController::class, 'store'])->middleware('permission:commitment.create');
    Route::get('commitment-forms/{commitmentForm}', [CommitmentFormController::class, 'show'])->middleware('permission:commitment.view');
    Route::put('commitment-forms/{commitmentForm}', [CommitmentFormController::class, 'update'])->middleware('permission:commitment.update');
    Route::delete('commitment-forms/{commitmentForm}', [CommitmentFormController::class, 'destroy'])->middleware('permission:commitment.update');
    Route::get('commitment-documents', [CommitmentDocumentController::class, 'show'])->middleware('permission:commitment.view');
    Route::put('commitment-documents', [CommitmentDocumentController::class, 'update'])->middleware('permission:commitment.manage');

    // ---- 11c. FEES (one record per student program) ----
    // The unique key on student_program_id makes the fee record 1:1 with the
    // program. Payments are recorded in the fee ledger under the fee; the
    // summary route must stay above the resource so "fees/summary" is not
    // captured as fees/{fee}.
    Route::get('fees/summary', [FeeController::class, 'summary'])->middleware('permission:fee.view');
    Route::get('fees/{fee}/payments', [FeePaymentController::class, 'index'])->middleware('permission:fee.view');
    Route::post('fees/{fee}/payments', [FeePaymentController::class, 'store'])->middleware('permission:fee.update');
    Route::delete('fees/{fee}/payments/{payment}', [FeePaymentController::class, 'destroy'])->middleware('permission:fee.update');
    Route::apiResource('fees', FeeController::class)->middleware('permission:fee');
    Route::post('verification-forms/{verificationForm}/referees', [VerificationFormController::class, 'storeReferee'])->middleware('permission:verification.update');
    Route::delete('verification-forms/{verificationForm}/referees/{defenseReferee}', [VerificationFormController::class, 'destroyReferee'])->middleware('permission:verification.update');
    Route::get('defense-evaluations', [DefenseController::class, 'index'])->middleware('permission:evaluation.view');
    Route::post('defense-evaluations', [DefenseController::class, 'store'])->middleware('permission:evaluation.create');
    Route::get('defense-evaluations/{defenseEvaluation}', [DefenseController::class, 'show'])->middleware('permission:evaluation.view');
    Route::put('defense-evaluations/{defenseEvaluation}', [DefenseController::class, 'update'])->middleware('permission:evaluation.update');
    Route::delete('defense-evaluations/{defenseEvaluation}', [DefenseController::class, 'destroy'])->middleware('permission:evaluation.delete');
    Route::post('defense-evaluations/{defenseEvaluation}/scores', [DefenseController::class, 'storeScore'])->middleware('permission:evaluation.update');
    Route::post('defense-evaluations/{defenseEvaluation}/thesis-scores', [DefenseController::class, 'storeThesisScores'])->middleware('permission:evaluation.update');
    Route::post('defense-evaluations/{defenseEvaluation}/referees', [DefenseController::class, 'storeReferee'])->middleware('permission:evaluation.update');
    Route::post('defense-evaluations/{defenseEvaluation}/complete', [DefenseController::class, 'complete'])->middleware('permission:evaluation.approve');
    Route::get('participant-tables', [TableOfParticipantsController::class, 'index'])->middleware('permission:defense.view');
    Route::post('participant-tables', [TableOfParticipantsController::class, 'store'])->middleware('permission:defense.create');
    Route::get('participant-tables/{tableOfParticipants}', [TableOfParticipantsController::class, 'show'])->middleware('permission:defense.view');
    Route::get('participant-tables/{tableOfParticipants}/participants', [TableOfParticipantsController::class, 'participants'])->middleware('permission:defense.view');
    Route::post('participant-tables/{tableOfParticipants}/participants', [TableOfParticipantsController::class, 'storeParticipant'])->middleware('permission:defense.create');
    Route::put('participant-tables/{tableOfParticipants}/participants/{participant}', [TableOfParticipantsController::class, 'updateParticipant'])->middleware('permission:defense.update');
    Route::delete('participant-tables/{tableOfParticipants}/participants/{participant}', [TableOfParticipantsController::class, 'destroyParticipant'])->middleware('permission:defense.update');
    Route::get('evaluation-criteria', [ReferenceDataController::class, 'criteria'])->middleware('permission:evaluation.view');
    Route::get('evaluation-criteria/active', [ReferenceDataController::class, 'activeCriteria'])->middleware('permission:evaluation.view');
    Route::put('evaluation-criteria/reorder', [ReferenceDataController::class, 'reorder'])->middleware('permission:criterion.update');
    Route::put('evaluation-criteria/category', [ReferenceDataController::class, 'renameCategory'])->middleware('permission:criterion.update');
    Route::post('evaluation-criteria', [ReferenceDataController::class, 'storeCriterion'])->middleware('permission:criterion.update');
    Route::put('evaluation-criteria/{evaluationCriterion}', [ReferenceDataController::class, 'updateCriterion'])->middleware('permission:criterion.update');
    Route::delete('evaluation-criteria/{evaluationCriterion}', [ReferenceDataController::class, 'destroyCriterion'])->middleware('permission:criterion.update');
    Route::get('locations-of-presentation', [ReferenceDataController::class, 'locations'])->middleware('permission:defense.view');
    Route::post('locations-of-presentation', [ReferenceDataController::class, 'storeLocation'])->middleware('permission:criterion.update');
    Route::put('locations-of-presentation/{locationOfPresentation}', [ReferenceDataController::class, 'updateLocation'])->middleware('permission:criterion.update');
    Route::delete('locations-of-presentation/{locationOfPresentation}', [ReferenceDataController::class, 'destroyLocation'])->middleware('permission:criterion.update');

    // ---- 13. DOCUMENT MANAGEMENT API (FR-162..186) ----
    Route::get('receiving-documents', [ReceivingDocumentController::class, 'index'])->middleware('permission:receiving-document.view');
    Route::post('receiving-documents', [ReceivingDocumentController::class, 'store'])->middleware('permission:receiving-document.create');
    Route::get('receiving-documents/{receivingDocument}', [ReceivingDocumentController::class, 'show'])->middleware('permission:receiving-document.view');
    Route::put('receiving-documents/{receivingDocument}', [ReceivingDocumentController::class, 'update'])->middleware('permission:receiving-document.update');
    Route::get('libraries', [LibraryController::class, 'index'])->middleware('permission:library.view');
    Route::post('libraries', [LibraryController::class, 'store'])->middleware('permission:library.create');
    Route::get('libraries/{library}', [LibraryController::class, 'show'])->middleware('permission:library.view');
    Route::put('libraries/{library}', [LibraryController::class, 'update'])->middleware('permission:library.update');
    Route::delete('libraries/{library}', [LibraryController::class, 'destroy'])->middleware('permission:library.delete');
    Route::get('libraries/{library}/librarians', [LibraryController::class, 'librarians'])->middleware('permission:library.view');
    Route::post('libraries/{library}/librarians', [LibraryController::class, 'storeLibrarian'])->middleware('permission:library.update');
    Route::delete('libraries/{library}/librarians/{librarian}', [LibraryController::class, 'destroyLibrarian'])->middleware('permission:library.update');
    Route::get('document-approvals', [DocumentLibraryApprovalController::class, 'index'])->middleware('permission:document.approve');
    Route::post('document-approvals', [DocumentLibraryApprovalController::class, 'store'])->middleware('permission:document.approve');
    Route::get('document-approvals/{documentLibraryApproval}', [DocumentLibraryApprovalController::class, 'show'])->middleware('permission:document.approve');
    Route::put('document-approvals/{documentLibraryApproval}', [DocumentLibraryApprovalController::class, 'update'])->middleware('permission:document.approve');

    // ---- 14. THESIS CHECKLIST API (FR-187..202) ----
    Route::get('checklist/categories', [ThesisChecklistController::class, 'categories'])->middleware('permission:checklist.view');
    Route::post('checklist/categories', [ThesisChecklistController::class, 'storeCategory'])->middleware('permission:checklist.update');
    Route::put('checklist/categories/reorder', [ThesisChecklistController::class, 'reorderCategories'])->middleware('permission:checklist.update');
    Route::put('checklist/categories/{checklistCategory}', [ThesisChecklistController::class, 'updateCategory'])->middleware('permission:checklist.update');
    Route::delete('checklist/categories/{checklistCategory}', [ThesisChecklistController::class, 'destroyCategory'])->middleware('permission:checklist.update');
    Route::put('checklist/categories/reorder', [ThesisChecklistController::class, 'reorderCategories'])->middleware('permission:checklist.update');
    Route::get('checklist/questions', [ThesisChecklistController::class, 'questions'])->middleware('permission:checklist.view');
    Route::post('checklist/questions', [ThesisChecklistController::class, 'storeQuestion'])->middleware('permission:checklist.update');
    Route::put('checklist/questions/{checklistQuestion}', [ThesisChecklistController::class, 'updateQuestion'])->middleware('permission:checklist.update');
    Route::delete('checklist/questions/{checklistQuestion}', [ThesisChecklistController::class, 'destroyQuestion'])->middleware('permission:checklist.update');
    Route::get('checklists', [ThesisChecklistController::class, 'index'])->middleware('permission:checklist.view');
    Route::post('checklists', [ThesisChecklistController::class, 'store'])->middleware('permission:checklist.create');
    Route::get('checklists/{thesisChecklist}', [ThesisChecklistController::class, 'show'])->middleware('permission:checklist.view');
    Route::put('checklists/{thesisChecklist}', [ThesisChecklistController::class, 'update'])->middleware('permission:checklist.update');
    Route::delete('checklists/{thesisChecklist}', [ThesisChecklistController::class, 'destroy'])->middleware('permission:checklist.update');
    Route::get('checklists/{thesisChecklist}/answers', [ThesisChecklistController::class, 'answers'])->middleware('permission:checklist.view');
    Route::post('checklists/{thesisChecklist}/answers', [ThesisChecklistController::class, 'storeAnswer'])->middleware('permission:checklist.update');
    Route::delete('checklists/{thesisChecklist}/answers', [ThesisChecklistController::class, 'destroyAnswer'])->middleware('permission:checklist.update');
    Route::get('constants', [ReferenceDataController::class, 'constants'])->middleware('permission:checklist.view');

    // ---- 15. AUDIT TRAIL API (SEC-035..038) ----
    Route::get('activity-logs/actions', [ActivityLogController::class, 'actions'])->middleware('permission:user.view');
    Route::get('activity-logs', [ActivityLogController::class, 'index'])->middleware('permission:user.view');

    // ---- 16. DASHBOARD API (FR-212) ----
    Route::get('dashboard', [DashboardController::class, 'dashboard'])->middleware('permission:dashboard.view');
    Route::get('dashboard/trend', [DashboardController::class, 'trend'])->middleware('permission:dashboard.view');
    Route::get('dashboard/upcoming', [DashboardController::class, 'upcoming'])->middleware('permission:dashboard.view');

    // ---- 17. ABOUT US TEAM (contact info editable by Super Admin) ----
    // GET is open to any signed-in user (the About page is not gated);
    // only updating the contact rows requires system.admin.
    Route::get('about/team', [AboutController::class, 'team']);
    Route::put('about/team/{member}', [AboutController::class, 'update'])->middleware('permission:system.admin');
});
