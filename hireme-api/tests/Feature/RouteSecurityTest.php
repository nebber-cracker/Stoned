<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RouteSecurityTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        if (
            DB::connection()->getDriverName() !== 'sqlite'
            || config('database.connections.sqlite.database') !== ':memory:'
        ) {
            $this->markTestSkipped('RouteSecurityTest requires isolated SQLite :memory:.');
        }

        Schema::dropIfExists('users');
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('password')->nullable();
            $table->string('role')->default('student');
            $table->boolean('onboarding_completed')->default(true);
            $table->timestamps();
        });
    }

    public function test_destructive_and_debug_web_routes_are_disabled_outside_local(): void
    {
        $this->get('/reset-to-admin-only')->assertNotFound();
        $this->get('/debug-db')->assertNotFound();
        $this->get('/run-migrate')->assertNotFound();
    }

    public function test_mail_diagnostic_requires_authenticated_admin(): void
    {
        $this->getJson('/api/mail-diagnostic')->assertUnauthorized();

        $student = User::create([
            'name'  => 'Student User',
            'email' => 'student@chmsu.edu.ph',
            'role'  => 'student',
        ]);
        Sanctum::actingAs($student);
        $this->getJson('/api/mail-diagnostic')->assertForbidden();

        $admin = User::create([
            'name'  => 'Admin User',
            'email' => 'admin@chmsu.edu.ph',
            'role'  => 'admin',
        ]);
        Sanctum::actingAs($admin);
        $this->getJson('/api/mail-diagnostic')
            ->assertOk()
            ->assertJson(['status' => 'ready']);
    }
}
