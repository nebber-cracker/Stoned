<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supervisor_hour_logs', function (Blueprint $table) {
            if (!Schema::hasColumn('supervisor_hour_logs', 'base_hours')) {
                $table->decimal('base_hours', 5, 2)->nullable()->after('hours');
            }
            if (!Schema::hasColumn('supervisor_hour_logs', 'is_double_hours')) {
                $table->boolean('is_double_hours')->default(false)->after('base_hours');
            }
        });

        DB::table('supervisor_hour_logs')
            ->whereNull('base_hours')
            ->update(['base_hours' => DB::raw('hours')]);
    }

    public function down(): void
    {
        Schema::table('supervisor_hour_logs', function (Blueprint $table) {
            if (Schema::hasColumn('supervisor_hour_logs', 'is_double_hours')) {
                $table->dropColumn('is_double_hours');
            }
            if (Schema::hasColumn('supervisor_hour_logs', 'base_hours')) {
                $table->dropColumn('base_hours');
            }
        });
    }
};
