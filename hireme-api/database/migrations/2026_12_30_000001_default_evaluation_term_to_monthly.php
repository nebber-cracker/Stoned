<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Change default evaluation term from legacy 'endterm'/'both' to 'monthly'
     * without altering or deleting any existing historical evaluation records.
     */
    public function up(): void
    {
        if (Schema::hasTable('student_evaluations') && Schema::hasColumn('student_evaluations', 'term')) {
            Schema::table('student_evaluations', function (Blueprint $table) {
                $table->string('term', 20)->default('monthly')->change();
            });
        }

        if (Schema::hasTable('evaluation_templates') && Schema::hasColumn('evaluation_templates', 'term')) {
            Schema::table('evaluation_templates', function (Blueprint $table) {
                $table->string('term', 20)->default('monthly')->change();
            });
        }
    }

    /**
     * Reverse the default column changes.
     */
    public function down(): void
    {
        if (Schema::hasTable('student_evaluations') && Schema::hasColumn('student_evaluations', 'term')) {
            Schema::table('student_evaluations', function (Blueprint $table) {
                $table->string('term', 20)->default('endterm')->change();
            });
        }

        if (Schema::hasTable('evaluation_templates') && Schema::hasColumn('evaluation_templates', 'term')) {
            Schema::table('evaluation_templates', function (Blueprint $table) {
                $table->string('term', 20)->default('both')->change();
            });
        }
    }
};
