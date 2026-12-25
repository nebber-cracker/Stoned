<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('student_ojt_interests')) {
            Schema::table('student_ojt_interests', function (Blueprint $table) {
                if (!Schema::hasColumn('student_ojt_interests', 'initiated_by')) {
                    $table->string('initiated_by', 20)->default('student');
                }
                if (!Schema::hasColumn('student_ojt_interests', 'invited_by_user_id')) {
                    $table->foreignId('invited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('student_ojt_interests', 'invited_at')) {
                    $table->timestamp('invited_at')->nullable();
                }
                if (!Schema::hasColumn('student_ojt_interests', 'invite_message')) {
                    $table->text('invite_message')->nullable();
                }
                if (!Schema::hasColumn('student_ojt_interests', 'invite_responded_at')) {
                    $table->timestamp('invite_responded_at')->nullable();
                }
            });
        }

        if (Schema::hasTable('job_applications')) {
            Schema::table('job_applications', function (Blueprint $table) {
                if (!Schema::hasColumn('job_applications', 'initiated_by')) {
                    $table->string('initiated_by', 20)->default('applicant');
                }
                if (!Schema::hasColumn('job_applications', 'invited_by_user_id')) {
                    $table->foreignId('invited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
                }
                if (!Schema::hasColumn('job_applications', 'invited_at')) {
                    $table->timestamp('invited_at')->nullable();
                }
                if (!Schema::hasColumn('job_applications', 'invite_message')) {
                    $table->text('invite_message')->nullable();
                }
                if (!Schema::hasColumn('job_applications', 'invite_responded_at')) {
                    $table->timestamp('invite_responded_at')->nullable();
                }
            });

            $driver = DB::getDriverName();
            if ($driver === 'pgsql') {
                DB::statement('ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_status_check');
                DB::statement("
                    ALTER TABLE job_applications
                    ADD CONSTRAINT job_applications_status_check
                    CHECK (status::text = ANY (ARRAY[
                        'applied'::text,
                        'invited'::text,
                        'invite_declined'::text,
                        'invite_expired'::text,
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
    }

    public function down(): void
    {
        if (Schema::hasTable('job_applications')) {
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
                        'onboarding'::text,
                        'hired'::text,
                        'withdrawn'::text,
                        'rejected'::text
                    ]))
                ");
            }

            Schema::table('job_applications', function (Blueprint $table) {
                if (Schema::hasColumn('job_applications', 'invited_by_user_id')) {
                    $table->dropConstrainedForeignId('invited_by_user_id');
                }
                foreach (['initiated_by', 'invited_at', 'invite_message', 'invite_responded_at'] as $col) {
                    if (Schema::hasColumn('job_applications', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }

        if (Schema::hasTable('student_ojt_interests')) {
            Schema::table('student_ojt_interests', function (Blueprint $table) {
                if (Schema::hasColumn('student_ojt_interests', 'invited_by_user_id')) {
                    $table->dropConstrainedForeignId('invited_by_user_id');
                }
                foreach (['initiated_by', 'invited_at', 'invite_message', 'invite_responded_at'] as $col) {
                    if (Schema::hasColumn('student_ojt_interests', $col)) {
                        $table->dropColumn($col);
                    }
                }
            });
        }
    }
};
