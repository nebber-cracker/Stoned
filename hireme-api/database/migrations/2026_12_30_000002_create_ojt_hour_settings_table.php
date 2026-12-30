<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('ojt_hour_settings')) {
            Schema::create('ojt_hour_settings', function (Blueprint $table) {
                $table->id();
                $table->string('scope', 20)->default('global'); // 'global' or 'program'
                $table->string('course', 255)->nullable();
                $table->string('campus', 100)->nullable();
                $table->unsignedInteger('company_required_hours')->default(500);
                $table->unsignedInteger('supervisor_required_hours')->default(100);
                $table->unsignedInteger('total_required_hours')->default(600);
                $table->foreignId('updated_by_user_id')->nullable()->constrained('users')->nullOnDelete();
                $table->text('change_reason')->nullable();
                $table->timestamps();

                $table->index(['scope', 'course', 'campus']);
            });

            DB::table('ojt_hour_settings')->insert([
                'scope'                     => 'global',
                'course'                    => null,
                'campus'                    => null,
                'company_required_hours'    => 500,
                'supervisor_required_hours' => 100,
                'total_required_hours'      => 600,
                'updated_by_user_id'        => null,
                'change_reason'             => 'Initial institutional OJT hour requirement (500h company + 100h coordinator).',
                'created_at'                => now(),
                'updated_at'                => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('ojt_hour_settings');
    }
};
