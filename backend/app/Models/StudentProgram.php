<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * Central academic entity connecting a student to a graduate program
 * (FR-091..099 / BR-011). All workflow documents reference this record.
 */
class StudentProgram extends Model
{
    protected $table = 'student_programs';

    protected $primaryKey = 'student_program_id';

    protected $fillable = [
        'student_id',
        'department_id',
        'degree_id',
        'educational_plan_id',
        'class_id',
        'semester_id',
        'supervisor_teacher_id',
        'decision_id',
        'suggested_topic_id',
        'academic_status',
        'start_date',
        'enrollment_date',
        'graduation_year',
        'section',
        'concours_id',
        'phd_concours_id',
    ];

    protected function casts(): array
    {
        return [
            'start_date'      => 'date',
            'enrollment_date' => 'date',
        ];
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function degree(): BelongsTo
    {
        return $this->belongsTo(Degree::class, 'degree_id');
    }

    public function educationalPlan(): BelongsTo
    {
        return $this->belongsTo(EducationalPlan::class, 'educational_plan_id');
    }

    public function class(): BelongsTo
    {
        return $this->belongsTo(AcademicClass::class, 'class_id');
    }

    public function semester(): BelongsTo
    {
        return $this->belongsTo(Semester::class, 'semester_id');
    }

    public function supervisorTeacher(): BelongsTo
    {
        return $this->belongsTo(SupervisorTeacher::class, 'supervisor_teacher_id');
    }

    public function suggestedTopic(): BelongsTo
    {
        return $this->belongsTo(SuggestedTopic::class, 'suggested_topic_id');
    }

    public function committeeDecision(): BelongsTo
    {
        return $this->belongsTo(CommitteeDecision::class, 'decision_id');
    }

    /** The program's suggestion form (one per program, BR-016). */
    public function suggestionForm(): HasOne
    {
        return $this->hasOne(SuggestionForm::class, 'student_program_id');
    }
}
