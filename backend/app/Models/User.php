<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Collection;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $table = 'users';

    protected $primaryKey = 'user_id';

    protected $fillable = [
        'username',
        'password_hash',
        'email',
        'avatar_path',
        'status',
        'last_login_at',
    ];

    protected $hidden = [
        'password_hash',
        'password',
    ];

    protected function casts(): array
    {
        return [
            'last_login_at' => 'datetime',
        ];
    }

    /**
     * Laravel expects a `password` column; our schema stores `password_hash`
     * (SEC-003/004). Expose it as the auth password.
     */
    public function getAuthPassword(): string
    {
        return $this->password_hash;
    }

    public function roles(): BelongsToMany
    {
        return $this->belongsToMany(Role::class, 'user_role', 'user_id', 'role_id');
    }

    public function organizations(): HasMany
    {
        return $this->hasMany(UserOrganization::class, 'user_id');
    }

    /** The supervisor-teacher record linked to this account (SEC-019). */
    public function supervisorTeacher(): HasOne
    {
        return $this->hasOne(SupervisorTeacher::class, 'user_id');
    }

    /**
     * All permissions granted through the user's roles (RBAC: permissions are
     * never assigned directly to users — BR-044, SEC-010).
     */
    public function permissions(): Collection
    {
        return $this->roles->loadMissing('permissions')
            ->flatMap(fn (Role $role) => $role->permissions)
            ->unique('permission_id')
            ->values();
    }

    /** @return string[] */
    public function permissionCodes(): array
    {
        return $this->permissions()->pluck('permission_name')->all();
    }

    public function hasPermission(string $permission): bool
    {
        return in_array($permission, $this->permissionCodes(), true);
    }
}
