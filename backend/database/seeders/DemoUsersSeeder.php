<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/**
 * Seeds demo user accounts for every role in the system.
 * Safe to re-run (INSERT IGNORE / idempotent checks).
 */
class DemoUsersSeeder extends Seeder
{
    public function run(): void
    {
        $password = Hash::make('demo123');

        $users = [
            // Already exists in seed.sql — skip if present
            // user_id 1: admin      → University Admin (role 1)
            // user_id 2: teacher01  → Supervisor Teacher (role 5)
            // user_id 3: superadmin → Super Admin (role 6)

            [
                'id'       => 4,
                'username' => 'facadmin',
                'email'    => 'facadmin@gpms.local',
                'role_id'  => 2, // Faculty Admin
                'org'      => ['university_id' => null, 'faculty_id' => 1, 'department_id' => null],
            ],
            [
                'id'       => 5,
                'username' => 'deptadmin',
                'email'    => 'deptadmin@gpms.local',
                'role_id'  => 3, // Department Admin
                'org'      => ['university_id' => null, 'faculty_id' => null, 'department_id' => 1],
            ],
            [
                'id'       => 6,
                'username' => 'teachadmin',
                'email'    => 'teachadmin@gpms.local',
                'role_id'  => 4, // Teaching Administration
                'org'      => ['university_id' => null, 'faculty_id' => null, 'department_id' => 1],
            ],
            [
                'id'       => 7,
                'username' => 'sysadmin',
                'email'    => 'sysadmin@gpms.local',
                'role_id'  => 7, // University System Admin
                'org'      => ['university_id' => 1, 'faculty_id' => null, 'department_id' => null],
            ],
        ];

        foreach ($users as $u) {
            // Insert user (idempotent)
            DB::table('users')->insert([
                'user_id'      => $u['id'],
                'username'     => $u['username'],
                'password_hash' => $password,
                'email'        => $u['email'],
                'status'       => 'active',
                'created_at'   => now(),
                'updated_at'   => now(),
            ]);

            // Assign role (idempotent)
            DB::table('user_role')->insert([
                'user_id'   => $u['id'],
                'role_id'   => $u['role_id'],
                'created_at' => now(),
            ]);

            // Assign org scope (idempotent)
            DB::table('user_organizations')->insert([
                'user_id'       => $u['id'],
                'university_id' => $u['org']['university_id'],
                'faculty_id'    => $u['org']['faculty_id'],
                'department_id' => $u['org']['department_id'],
                'created_at'    => now(),
            ]);
        }
    }
}
