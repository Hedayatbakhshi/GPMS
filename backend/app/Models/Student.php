<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Student extends Model
{
    protected $table = 'students';

    protected $primaryKey = 'student_id';

    protected $fillable = [
        'registration_number',
        'name',
        'father_name',
        'grandfather_name',
        'last_name',
        'name_dari',
        'name_english',
        'last_name_english',
        'father_name_english',
        'grandfather_name_english',
        'contact_information',
        'email',
        'photo_path',
        'gender',
        'date_of_birth',
        'birthplace',
        'birthplace_dari',
        'birthplace_english',
        'province_dari',
        'province_english',
        'permanent_province',
        'permanent_district',
        'permanent_village',
        'current_province',
        'current_district',
        'current_village',
        'tazkira_number',
        'tazkira_volume',
        'tazkira_page',
        'tazkira_registration_number',
        'tazkira_electronic',
        'bachelor_institution',
        'bachelor_field',
        'bachelor_graduation_year',
        'admission_year',
        'concours_score',
        'master_institution',
        'master_field',
        'master_graduation_year',
        'master_admission_year',
        'job_title',
        'workplace',
        'ministry',
        'office_location',
        'emergency_contact_name',
        'emergency_contact_relationship',
        'emergency_contact_phone',
        'emergency_contact_address',
    ];

    protected $casts = [
        'date_of_birth' => 'date',
        'bachelor_graduation_year' => 'integer',
        'admission_year' => 'integer',
        'concours_score' => 'decimal:2',
        'master_graduation_year' => 'integer',
        'master_admission_year' => 'integer',
    ];

    public function studentPrograms(): HasMany
    {
        return $this->hasMany(StudentProgram::class, 'student_id');
    }
}
