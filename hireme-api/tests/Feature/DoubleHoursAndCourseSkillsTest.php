<?php

namespace Tests\Feature;

use App\Models\OjtRecord;
use App\Models\StudentOjtInterest;
use App\Models\StudentProfile;
use App\Models\SupervisorHourLog;
use App\Models\SupervisorProfile;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DoubleHoursAndCourseSkillsTest extends TestCase
{
    private User $supervisorUser;
    private User $studentOne;
    private User $studentTwo;

    protected function setUp(): void
    {
        parent::setUp();

        if (
            DB::connection()->getDriverName() !== 'sqlite'
            || config('database.connections.sqlite.database') !== ':memory:'
        ) {
            $this->markTestSkipped('DoubleHoursAndCourseSkillsTest requires isolated SQLite :memory:.');
        }

        $this->rebuildTestSchema();
        $this->seedFixtures();
    }

    private function rebuildTestSchema(): void
    {
        $tables = [
            'app_notifications',
            'ojt_pull_out_requests',
            'supervisor_hour_logs',
            'ojt_records',
            'student_ojt_interests',
            'student_profiles',
            'graduate_profiles',
            'supervisor_profiles',
            'users',
        ];

        foreach ($tables as $table) {
            Schema::dropIfExists($table);
        }

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('password')->nullable();
            $table->string('role')->default('student');
            $table->string('avatar_url')->nullable();
            $table->timestamps();
        });

        Schema::create('supervisor_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('course')->nullable();
            $table->string('campus')->nullable();
            $table->string('position')->nullable();
            $table->timestamps();
        });

        Schema::create('student_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('program')->nullable();
            $table->string('campus')->nullable();
            $table->string('approval_status')->default('approved');
            $table->timestamps();
        });

        Schema::create('graduate_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('is_alumni')->nullable();
            $table->timestamps();
        });

        Schema::create('student_ojt_interests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedBigInteger('posting_id')->nullable();
            $table->string('status')->default('interested');
            $table->timestamps();
        });

        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('company_name')->nullable();
            $table->integer('required_hours')->default(600);
            $table->integer('company_required_hours')->default(500);
            $table->integer('supervisor_required_hours')->default(100);
            $table->decimal('company_hours', 8, 2)->default(0);
            $table->decimal('supervisor_hours', 8, 2)->default(0);
            $table->decimal('completed_hours', 8, 2)->default(0);
            $table->string('status')->default('active');
            $table->timestamps();
        });

        Schema::create('supervisor_hour_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('ojt_record_id')->nullable()->constrained('ojt_records')->nullOnDelete();
            $table->foreignId('supervisor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('batch_id', 36)->nullable();
            $table->string('title', 150)->nullable();
            $table->text('reason');
            $table->date('activity_date');
            $table->decimal('hours', 5, 2);
            $table->decimal('base_hours', 5, 2)->nullable();
            $table->boolean('is_double_hours')->default(false);
            $table->foreignId('edited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('edited_at')->nullable();
            $table->foreignId('deleted_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->softDeletes();
            $table->timestamps();
        });

        Schema::create('ojt_pull_out_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedBigInteger('ojt_record_id')->nullable();
            $table->string('status')->default('pending');
            $table->decimal('credited_hours', 8, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('app_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type')->nullable();
            $table->string('title')->nullable();
            $table->text('message')->nullable();
            $table->text('data')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamps();
        });
    }

    private function seedFixtures(): void
    {
        $this->supervisorUser = User::create([
            'name'     => 'Prof. Coordinator',
            'email'    => 'coord@chmsu.edu.ph',
            'password' => bcrypt('password'),
            'role'     => 'supervisor',
        ]);
        SupervisorProfile::create([
            'user_id'  => $this->supervisorUser->id,
            'course'   => 'BSIT',
            'campus'   => 'Talisay',
            'position' => 'OJT Coordinator',
        ]);

        $this->studentOne = User::create([
            'name'     => 'Juan Trainee',
            'email'    => 'juan@chmsu.edu.ph',
            'password' => bcrypt('password'),
            'role'     => 'student',
        ]);
        StudentProfile::create([
            'user_id'         => $this->studentOne->id,
            'program'         => 'BSIT',
            'campus'          => 'Talisay',
            'approval_status' => 'approved',
        ]);
        OjtRecord::create([
            'user_id'                   => $this->studentOne->id,
            'company_name'              => 'Acme Tech',
            'required_hours'            => 600,
            'company_required_hours'    => 500,
            'supervisor_required_hours' => 100,
            'company_hours'             => 100,
            'supervisor_hours'          => 0,
            'completed_hours'           => 100,
            'status'                    => 'active',
        ]);

        $this->studentTwo = User::create([
            'name'     => 'Maria Trainee',
            'email'    => 'maria@chmsu.edu.ph',
            'password' => bcrypt('password'),
            'role'     => 'student',
        ]);
        StudentProfile::create([
            'user_id'         => $this->studentTwo->id,
            'program'         => 'BSIT',
            'campus'          => 'Talisay',
            'approval_status' => 'approved',
        ]);
        $recTwo = OjtRecord::create([
            'user_id'                   => $this->studentTwo->id,
            'company_name'              => 'Acme Tech',
            'required_hours'            => 600,
            'company_required_hours'    => 500,
            'supervisor_required_hours' => 100,
            'company_hours'             => 200,
            'supervisor_hours'          => 95,
            'completed_hours'           => 295,
            'status'                    => 'active',
        ]);
        SupervisorHourLog::create([
            'student_user_id'    => $this->studentTwo->id,
            'ojt_record_id'      => $recTwo->id,
            'supervisor_user_id' => $this->supervisorUser->id,
            'reason'             => 'Prior seminars',
            'activity_date'      => now()->subDays(5)->toDateString(),
            'hours'              => 95,
            'base_hours'         => 95,
            'is_double_hours'    => false,
        ]);
    }

    public function test_supervisor_can_credit_single_and_batch_double_hours_and_edit_entries(): void
    {
        Sanctum::actingAs($this->supervisorUser);

        // Single add with Double Hours (4 base * 2 = 8 credited)
        $res = $this->postJson("/api/supervisor/trainees/{$this->studentOne->id}/supervisor-hours", [
            'hours'           => 4,
            'is_double_hours' => true,
            'title'           => 'CHMSU Foundation Holiday Event',
            'reason'          => 'Special Holiday Activity (2x)',
            'activity_date'   => now()->toDateString(),
        ]);

        $res->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('entry.hours', 8)
            ->assertJsonPath('entry.base_hours', 4)
            ->assertJsonPath('entry.is_double_hours', true)
            ->assertJsonPath('summary.supervisor_hours', 8);

        // Exceeds 100h when doubled -> rejected 422
        $fail = $this->postJson("/api/supervisor/trainees/{$this->studentOne->id}/supervisor-hours", [
            'hours'           => 50,
            'is_double_hours' => true,
            'reason'          => 'Too many double hours',
        ]);
        $fail->assertStatus(422)->assertJsonPath('success', false);

        // Batch add with Double Hours (3 * 2 = 6 credited -> studentOne gets 6, studentTwo capped at +5)
        $batch = $this->postJson('/api/supervisor/supervisor-hours/batch', [
            'student_ids'     => [$this->studentOne->id, $this->studentTwo->id],
            'hours'           => 3,
            'is_double_hours' => true,
            'title'           => 'National Tech Summit',
            'reason'          => 'Approved Double-Credit Summit',
        ]);

        $batch->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.credited_count', 1)
            ->assertJsonPath('data.capped_count', 1)
            ->assertJsonPath('data.credited.0.applied_hours', 6)
            ->assertJsonPath('data.capped.0.applied_hours', 5);

        $this->assertEquals(14.0, (float) OjtRecord::where('user_id', $this->studentOne->id)->value('supervisor_hours'));
        $this->assertEquals(100.0, (float) OjtRecord::where('user_id', $this->studentTwo->id)->value('supervisor_hours'));

        // Edit first entry to remove Double Hours (4 base * 1 = 4 credited -> 4 + 6 = 10 total)
        $entryId = $res->json('entry.id');
        $edit = $this->putJson("/api/supervisor/supervisor-hours/{$entryId}", [
            'hours'           => 4,
            'is_double_hours' => false,
            'title'           => 'CHMSU Foundation Event (Standard)',
            'reason'          => 'Corrected to regular hours',
        ]);

        $edit->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('entry.hours', 4)
            ->assertJsonPath('entry.base_hours', 4)
            ->assertJsonPath('entry.is_double_hours', false)
            ->assertJsonPath('summary.supervisor_hours', 10);
    }

    public function test_skills_suggest_endpoint_returns_dynamic_course_skills(): void
    {
        $bsit = $this->getJson('/api/skills/suggest?course=BSIT');
        $bsit->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('course_code', 'BSIT');
        $bsitNames = collect($bsit->json('data'))->pluck('canonical')->all();
        $this->assertContains('Laravel', $bsitNames);
        $this->assertContains('HTML/CSS', $bsitNames);

        $bsa = $this->getJson('/api/skills/suggest?course=' . urlencode('Bachelor of Science in Accountancy'));
        $bsa->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('course_code', 'BSA');
        $bsaNames = collect($bsa->json('data'))->pluck('canonical')->all();
        $this->assertContains('Bookkeeping', $bsaNames);
        $this->assertContains('Tax Compliance', $bsaNames);

        $bshm = $this->getJson('/api/skills/suggest?course=BSHM');
        $bshm->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('course_code', 'BSHM');
        $bshmNames = collect($bshm->json('data'))->pluck('canonical')->all();
        $this->assertContains('Food & Beverage Service', $bshmNames);
    }
}
