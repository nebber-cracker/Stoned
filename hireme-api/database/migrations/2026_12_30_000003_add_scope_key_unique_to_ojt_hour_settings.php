<?php

use App\Services\CourseNormalizer;
use App\Services\OjtHourSettingsService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('ojt_hour_settings')) {
            return;
        }

        if (!Schema::hasColumn('ojt_hour_settings', 'scope_key')) {
            Schema::table('ojt_hour_settings', function (Blueprint $table) {
                $table->string('scope_key', 380)->nullable()->after('scope');
            });
        }

        // Backfill deterministic scope_key and remove duplicate rows (keeping latest id per key)
        $rows = DB::table('ojt_hour_settings')->orderByDesc('id')->get();
        $seen = [];
        foreach ($rows as $row) {
            $scope = strtolower((string) ($row->scope ?? 'global')) === 'program' ? 'program' : 'global';
            $normCourse = ($scope === 'program' && !empty($row->course))
                ? (CourseNormalizer::normalize((string) $row->course) ?: trim((string) $row->course))
                : null;
            $normCampus = $scope === 'program'
                ? OjtHourSettingsService::normalizeCampus($row->campus)
                : null;
            $key = OjtHourSettingsService::makeScopeKey($scope, $normCourse, $normCampus);

            if (isset($seen[$key])) {
                DB::table('ojt_hour_settings')->where('id', $row->id)->delete();
                continue;
            }
            $seen[$key] = true;
            DB::table('ojt_hour_settings')->where('id', $row->id)->update([
                'scope_key' => $key,
                'course'    => $normCourse,
                'campus'    => $normCampus,
            ]);
        }

        Schema::table('ojt_hour_settings', function (Blueprint $table) {
            $table->string('scope_key', 380)->nullable(false)->change();
            $table->unique('scope_key', 'ojt_hour_settings_scope_key_unique');
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('ojt_hour_settings')) {
            return;
        }
        Schema::table('ojt_hour_settings', function (Blueprint $table) {
            if (Schema::hasColumn('ojt_hour_settings', 'scope_key')) {
                $table->dropUnique('ojt_hour_settings_scope_key_unique');
                $table->dropColumn('scope_key');
            }
        });
    }
};
