<?php

use Illuminate\Support\Facades\Route;

Route::get('/storage/{path}', [\App\Http\Controllers\StorageController::class, 'serve'])
    ->where('path', '.*');

Route::get('/', function () {
    $dbStatus = 'Testing...';
    try {
        \Illuminate\Support\Facades\DB::connection()->getPdo();
        $dbStatus = 'Connected to PostgreSQL successfully';
    } catch (\Throwable $e) {
        $dbStatus = app()->environment('local')
            ? 'Database connection error: ' . $e->getMessage()
            : 'Database connection error';
    }

    return response()->json([
        'system'      => 'CHMSU HireMe API Server',
        'status'      => 'ONLINE',
        'environment' => app()->environment(),
        'app_key_set' => !empty(config('app.key')),
        'database'    => $dbStatus,
        'timestamp'   => now()->toIso8601String(),
    ]);
});

if (app()->environment('local')) {
    Route::get('/debug-db', function () {
        try {
            $tables = \Illuminate\Support\Facades\DB::select("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;");
            $tableList = array_map(fn($t) => $t->table_name, $tables);
            $userCount = in_array('users', $tableList) ? \App\Models\User::count() : 0;
            $hasTokens = in_array('personal_access_tokens', $tableList);
            return response()->json([
                'database_connected' => true,
                'table_count'        => count($tableList),
                'tables'             => $tableList,
                'users_count'        => $userCount,
                'has_tokens_table'   => $hasTokens,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'database_connected' => false,
                'error'              => $e->getMessage(),
            ], 500);
        }
    });

    Route::get('/run-migrate', function () {
        try {
            \Illuminate\Support\Facades\Artisan::call('migrate', ['--force' => true]);
            $output = \Illuminate\Support\Facades\Artisan::output();
            return response()->json([
                'success' => true,
                'output'  => $output,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'error'   => $e->getMessage(),
            ], 500);
        }
    });

    Route::get('/preview-email/company-invitation', function () {
        return new \App\Mail\CompanyInvitation(
            companyName: 'Nexora Technologies Inc.',
            contactPerson: 'Engr. Alyssa Vance',
            email: 'alyssa.vance@nexoratech.io',
            industry: 'Information Technology & Cloud Services',
            location: 'Bacolod City, Negros Occidental',
            phone: '+63 917 890 1234',
            moaStartDate: '2025-01-15',
            moaEndDate: '2028-01-15',
            moaStatus: 'Active',
            status: 'Pending',
            setPasswordUrl: 'http://localhost:5174/set-password.html?token=sample_token_xyz&email=alyssa.vance%40nexoratech.io',
            registeredBy: 'CHMSU CIER Admin',
        );
    });

    Route::get('/preview-email/company-registration', function () {
        return new \App\Mail\CompanyRegistrationConfirmation(
            companyName: 'Nexora Technologies Inc.',
            contactPerson: 'Engr. Alyssa Vance',
            email: 'alyssa.vance@nexoratech.io',
            industry: 'Information Technology & Cloud Services',
            location: 'Bacolod City, Negros Occidental',
            phone: '+63 917 890 1234',
        );
    });
}
