<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * The job_listings.employment_type column was created as enum('full_time','part_time',
     * 'contract','internship'), which PostgreSQL stores as VARCHAR + CHECK constraint and
     * MySQL/MariaDB stores as a strict ENUM. The frontend sends human-readable values like
     * 'Full-time', 'Part-time', 'Freelance', 'Remote', etc.
     */
    public function up(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE job_listings DROP CONSTRAINT IF EXISTS job_listings_employment_type_check');
        } elseif (in_array($driver, ['mysql', 'mariadb'], true)) {
            Schema::table('job_listings', function (Blueprint $table) {
                $table->string('employment_type', 60)->default('full_time')->change();
            });
        }
    }

    public function down(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement(
                "ALTER TABLE job_listings ADD CONSTRAINT job_listings_employment_type_check
                 CHECK (employment_type IN ('full_time','part_time','contract','internship',
                                            'Full-time','Part-time','Contract','Freelance','Remote','Internship'))"
            );
        } elseif (in_array($driver, ['mysql', 'mariadb'], true)) {
            Schema::table('job_listings', function (Blueprint $table) {
                $table->enum('employment_type', ['full_time', 'part_time', 'contract', 'internship'])
                    ->default('full_time')
                    ->change();
            });
        }
    }
};
