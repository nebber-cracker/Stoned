<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_status_check');
            DB::statement("
                ALTER TABLE job_applications
                ADD CONSTRAINT job_applications_status_check
                CHECK (status::text = ANY (ARRAY[
                    'applied'::text,
                    'reviewed'::text,
                    'screened'::text,
                    'interview'::text,
                    'interviewed'::text,
                    'offered'::text,
                    'onboarding'::text,
                    'hired'::text,
                    'withdrawn'::text,
                    'rejected'::text
                ]))
            ");
        } elseif (in_array($driver, ['mysql', 'mariadb'], true)) {
            Schema::table('job_applications', function (Blueprint $table) {
                $table->string('status', 40)->default('applied')->change();
            });
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_status_check');
            DB::statement("
                ALTER TABLE job_applications
                ADD CONSTRAINT job_applications_status_check
                CHECK (status::text = ANY (ARRAY[
                    'applied'::text,
                    'reviewed'::text,
                    'screened'::text,
                    'interview'::text,
                    'interviewed'::text,
                    'offered'::text,
                    'hired'::text,
                    'rejected'::text
                ]))
            ");
        }
    }
};
