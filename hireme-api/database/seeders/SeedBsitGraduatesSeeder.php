<?php

namespace Database\Seeders;

use App\Models\AlumniPeoAssessment;
use App\Models\AppNotification;
use App\Models\GraduateProfile;
use App\Models\JobseekerProfile;
use App\Models\OjtRecord;
use App\Models\PeoDefinition;
use App\Models\PortfolioProject;
use App\Models\StudentAchievement;
use App\Models\StudentEducation;
use App\Models\StudentExperience;
use App\Models\StudentProfile;
use App\Models\StudentSkill;
use App\Models\User;
use App\Services\CourseNormalizer;
use App\Services\PeoAnalyticsService;
use App\Services\SectionNormalizer;
use App\Services\SkillNormalizer;
use App\Services\StudentIdHelper;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;

class SeedBsitGraduatesSeeder extends Seeder
{
    private const COURSE = 'Bachelor of Science in Information Technology';
    private const CAMPUS = 'Alijis Campus';
    private const SECTION = 'A';
    private const SCHOOL = 'Carlos Hilado Memorial State University';
    private const DEFAULT_PASSWORD = 'CHMSU@Graduate2026';

    /**
     * Seed 20 realistic BSIT Section A graduates:
     * - 10 from Batch 2022-2023 (3+ years post-graduation career history)
     * - 10 from Batch 2024-2025 (1+ year post-graduation career history)
     *
     * Populates all relational tables required for:
     * - Admin Alumni Career Path & 3-Pillar PEO Analytics
     * - Supervisor Trainee Archive / Hall of Fame
     * - Graduate / Jobseeker ATS Portfolio & Job Matching
     * - Peer Networking ("People You May Know")
     * - Gender-matched persistent portrait avatars
     */
    public function run(): array
    {
        (new PeoAnalyticsService())->ensurePeoDefinitions();

        $peoDefs = PeoDefinition::where('program', self::COURSE)
            ->whereIn('code', ['PEO 1', 'PEO 2', 'PEO 3'])
            ->get()
            ->keyBy('code');

        $adminId = User::where('role', 'admin')->value('id');
        $hasNamePartCols = Schema::hasColumns('users', ['first_name', 'middle_initial', 'last_name']);
        $hasBirthDateCol = Schema::hasColumn('student_profiles', 'birth_date');

        $cohorts = $this->buildGraduateCohorts();
        $seeded = [];

        DB::transaction(function () use ($cohorts, $peoDefs, $adminId, $hasNamePartCols, $hasBirthDateCol, &$seeded) {
            foreach ($cohorts as $grad) {
                $course  = CourseNormalizer::normalize(self::COURSE);
                $section = SectionNormalizer::normalize(self::SECTION);
                $batch   = $grad['batch'];

                $fullName = $grad['middle_initial']
                    ? "{$grad['first_name']} {$grad['middle_initial']}. {$grad['last_name']}"
                    : "{$grad['first_name']} {$grad['last_name']}";

                $userAttrs = [
                    'name'                 => $fullName,
                    'password'             => Hash::make(self::DEFAULT_PASSWORD),
                    'must_change_password' => false,
                    'role'                 => 'graduate',
                    'onboarding_completed' => true,
                    'terms_accepted_at'    => Carbon::parse($grad['graduated_at']),
                    'terms_version'        => '1.0',
                    'terms_ip'             => '127.0.0.1',
                ];

                if ($hasNamePartCols) {
                    $userAttrs['first_name']     = $grad['first_name'];
                    $userAttrs['middle_initial'] = $grad['middle_initial'];
                    $userAttrs['last_name']      = $grad['last_name'];
                }

                $user = User::updateOrCreate(
                    ['email' => $grad['email']],
                    $userAttrs
                );

                // Generate deterministic CHMSU Student ID if not already assigned
                $existingStudentId = $user->graduateProfile?->student_id ?? $user->studentProfile?->student_id;
                $studentId = $existingStudentId ?: StudentIdHelper::generateCandidate(
                    $fullName,
                    $grad['birth_date'],
                    $grad['middle_initial']
                );

                $approvedAt = Carbon::parse($grad['graduated_at']);

                // 1. StudentProfile (historical academic + alumni status)
                $spAttrs = [
                    'school'              => self::SCHOOL,
                    'campus'              => self::CAMPUS,
                    'program'             => $course,
                    'year_level'          => 'Graduated',
                    'student_id'          => $studentId,
                    'section'             => $section,
                    'batch'               => $batch,
                    'status'              => 'alumni',
                    'headline'            => $grad['headline'],
                    'bio'                 => $grad['bio'],
                    'location'            => $grad['location'],
                    'phone'               => $grad['phone'],
                    'linkedin_url'        => "https://linkedin.com/in/{$grad['slug']}",
                    'portfolio_url'       => "https://{$grad['slug']}.dev",
                    'github_url'          => "https://github.com/{$grad['slug']}",
                    'resume_type'         => 'summary',
                    'resume_objective'    => $grad['bio'],
                    'registration_source' => 'admin',
                    'approval_status'     => 'approved',
                    'approved_by'         => $adminId,
                    'approved_at'         => $approvedAt,
                ];
                if ($hasBirthDateCol) {
                    $spAttrs['birth_date'] = $grad['birth_date'];
                }
                StudentProfile::updateOrCreate(['user_id' => $user->id], $spAttrs);

                // 2. GraduateProfile (alumni tracking & approval)
                GraduateProfile::updateOrCreate(
                    ['user_id' => $user->id],
                    [
                        'student_id'          => $studentId,
                        'year_graduated'      => $batch,
                        'campus'              => self::CAMPUS,
                        'course'              => $course,
                        'section'             => $section,
                        'employment_status'   => $grad['employment_status'],
                        'registration_source' => 'admin',
                        'approval_status'     => 'approved',
                        'approved_by'         => $adminId,
                        'approved_at'         => $approvedAt,
                    ]
                );

                // 3. JobseekerProfile (career portal state & completeness)
                JobseekerProfile::updateOrCreate(
                    ['user_id' => $user->id],
                    [
                        'desired_job_title'   => $grad['desired_job_title'],
                        'work_preference'     => $grad['work_preference'],
                        'years_of_experience' => $grad['years_of_experience'],
                        'headline'            => $grad['headline'],
                        'bio'                 => $grad['bio'],
                        'location'            => $grad['location'],
                        'portfolio_url'       => "https://{$grad['slug']}.dev",
                        'linkedin_url'        => "https://linkedin.com/in/{$grad['slug']}",
                        'phone'               => $grad['phone'],
                        'profile_completed'   => true,
                        'resume_type'         => 'summary',
                        'resume_objective'    => $grad['bio'],
                    ]
                );

                // 4. Completed OJT Record (required for Supervisor Trainee Archive & promotion provenance)
                OjtRecord::updateOrCreate(
                    ['user_id' => $user->id],
                    [
                        'company_name'              => $grad['ojt']['company'],
                        'supervisor_name'           => $grad['ojt']['supervisor'],
                        'supervisor_email'          => $grad['ojt']['supervisor_email'],
                        'location'                  => $grad['ojt']['location'],
                        'start_date'                => $grad['ojt']['start_date'],
                        'end_date'                  => $grad['ojt']['end_date'],
                        'required_hours'            => 600,
                        'company_required_hours'    => 500,
                        'supervisor_required_hours' => 100,
                        'completed_hours'           => 600.00,
                        'company_hours'             => 500.00,
                        'supervisor_hours'          => 100.00,
                        'status'                    => 'completed',
                        'schedule_days'             => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
                        'shift_start'               => '08:00',
                        'shift_end'                 => '17:00',
                        'lunch_start'               => '12:00',
                        'lunch_end'                 => '13:00',
                        'has_lunch_break'           => true,
                        'daily_hours'               => 8.0,
                        'weekly_hours'              => 40.0,
                        'schedule_confirmed_at'     => Carbon::parse($grad['ojt']['start_date']),
                    ]
                );

                // 5. Education (sync idempotently)
                StudentEducation::where('user_id', $user->id)->delete();
                foreach ($grad['education'] as $idx => $edu) {
                    StudentEducation::create([
                        'user_id'     => $user->id,
                        'school'      => $edu['school'],
                        'degree'      => $edu['degree'],
                        'year_start'  => $edu['year_start'],
                        'year_end'    => $edu['year_end'],
                        'gpa'         => $edu['gpa'] ?? null,
                        'description' => $edu['description'] ?? null,
                        'is_current'  => $edu['is_current'] ?? false,
                        'sort_order'  => $idx,
                    ]);
                }

                // 6. Experiences (OJT internship + post-graduation career path)
                StudentExperience::where('user_id', $user->id)->delete();
                foreach ($grad['experiences'] as $idx => $exp) {
                    StudentExperience::create([
                        'user_id'       => $user->id,
                        'role'          => $exp['role'],
                        'company'       => $exp['company'],
                        'location'      => $exp['location'],
                        'type'          => $exp['type'],
                        'period_start'  => $exp['period_start'],
                        'period_end'    => $exp['period_end'],
                        'description'   => $exp['description'],
                        'skills'        => $exp['skills'],
                        'is_current'    => $exp['is_current'],
                        'is_it_related' => $exp['is_it_related'],
                        'sort_order'    => $idx,
                    ]);
                }

                // 7. Normalized Skills
                StudentSkill::where('user_id', $user->id)->delete();
                foreach ($grad['skills'] as $idx => $sk) {
                    $norm = SkillNormalizer::normalize($sk['name']);
                    StudentSkill::create([
                        'user_id'        => $user->id,
                        'name'           => $norm['canonical'],
                        'category'       => $norm['category'] ?? 'technical',
                        'level'          => $sk['level'],
                        'endorsed_count' => $sk['endorsed'] ?? rand(1, 5),
                        'sort_order'     => $idx,
                    ]);
                }

                // 8. Portfolio Projects
                PortfolioProject::where('user_id', $user->id)->delete();
                foreach ($grad['projects'] as $idx => $proj) {
                    PortfolioProject::create([
                        'user_id'        => $user->id,
                        'title'          => $proj['title'],
                        'description'    => $proj['description'],
                        'tech_stack'     => $proj['tech_stack'],
                        'category'       => $proj['category'],
                        'role'           => $proj['role'],
                        'date_completed' => $proj['date_completed'],
                        'outcomes'       => $proj['outcomes'],
                        'is_featured'    => $idx === 0,
                        'sort_order'     => $idx,
                    ]);
                }

                // 9. Achievements & Industry Certifications
                StudentAchievement::where('user_id', $user->id)->delete();
                foreach ($grad['achievements'] as $idx => $ach) {
                    StudentAchievement::create([
                        'user_id'         => $user->id,
                        'title'           => $ach['title'],
                        'description'     => $ach['description'],
                        'type'            => $ach['type'],
                        'icon'            => $ach['type'] === 'certification' ? 'shield' : 'award',
                        'date'            => $ach['date'],
                        'issuer'          => $ach['issuer'],
                        'credential_id'   => $ach['credential_id'] ?? null,
                        'award_level'     => $ach['award_level'] ?? null,
                        'does_not_expire' => true,
                        'sort_order'      => $idx,
                    ]);
                }

                // 10. Direct PEO Tracer Survey Assessments (for respondents; non-respondents fall back to heuristic)
                AlumniPeoAssessment::where('user_id', $user->id)->delete();
                if (!empty($grad['peo_survey'])) {
                    foreach ($grad['peo_survey'] as $code => $entry) {
                        $peoDef = $peoDefs->get($code);
                        if (!$peoDef) {
                            continue;
                        }
                        AlumniPeoAssessment::create([
                            'user_id'           => $user->id,
                            'peo_id'            => $peoDef->id,
                            'score'             => $entry['score'],
                            'assessment_source' => 'direct_survey',
                            'survey_year'       => $grad['survey_year'] ?? '2026',
                            'evidence_summary'  => $entry['evidence'],
                        ]);
                    }
                }

                // 11. Graduation Promotion Notification (once per user)
                $hasNotif = AppNotification::where('user_id', $user->id)
                    ->where('type', 'graduation_promotion')
                    ->exists();
                if (!$hasNotif) {
                    AppNotification::send(
                        $user->id,
                        'graduation_promotion',
                        'Congratulations on your Graduation!',
                        "Your Batch {$batch} BSIT record and 600h OJT completion have been verified. Welcome to the CHMSU Alumni & Career Network!",
                        [
                            'year_graduated' => $batch,
                            'role'           => 'graduate',
                            'status'         => 'alumni',
                        ]
                    );
                }

                $seeded[] = [
                    'id'                => $user->id,
                    'student_id'        => $studentId,
                    'name'              => $fullName,
                    'email'             => $grad['email'],
                    'batch'             => $batch,
                    'section'           => $section,
                    'employment_status' => $grad['employment_status'],
                ];
            }
        });

        // Seed gender-matched portrait photos into PostgreSQL stored_files
        (new SeedStudentPortraitsSeeder())->run();

        return $seeded;
    }

    /**
     * Build 20 realistic BSIT Section A graduates:
     * - 10 in Batch 2022-2023 (graduated May 2023)
     * - 10 in Batch 2024-2025 (graduated May 2025)
     */
    private function buildGraduateCohorts(): array
    {
        return array_merge(
            $this->batch2022_2023(),
            $this->batch2024_2025()
        );
    }

    private function batch2022_2023(): array
    {
        return [
            [
                'first_name'          => 'Adrian',
                'middle_initial'      => 'M',
                'last_name'           => 'Villanueva',
                'email'               => 'adrian.villanueva.2223@chmsu.edu.ph',
                'slug'                => 'adrian-villanueva',
                'birth_date'          => '2001-03-14',
                'phone'               => '+63 917 412 8801',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Senior Full-Stack Engineer',
                'work_preference'     => 'hybrid',
                'years_of_experience' => '3_to_5',
                'headline'            => 'Senior Full-Stack Engineer (Laravel & React) | BSIT 2022-2023',
                'bio'                 => 'CHMSU BSIT Section A alumnus specializing in scalable Laravel APIs, React frontends, and cloud-native CI/CD deployments.',
                'ojt' => [
                    'company'          => 'Negros Digital Solutions Inc.',
                    'supervisor'       => 'Engr. Marco Bautista',
                    'supervisor_email' => 'marco.bautista@negrosdigital.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.38 (Cum Laude)',
                        'description' => 'Section A · Alijis Campus · Capstone Lead Developer',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Negros Digital Solutions Inc.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Completed 600 hours of OJT practicum developing internal ERP modules and automated reporting pipelines.',
                        'skills'        => ['PHP', 'Laravel', 'MySQL', 'Git'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Junior Web Developer',
                        'company'       => 'Negros Digital Solutions Inc.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Jul 2023',
                        'period_end'    => 'Dec 2024',
                        'description'   => 'Absorbed post-OJT to maintain multi-tenant SaaS backends and REST APIs.',
                        'skills'        => ['PHP', 'Laravel', 'JavaScript', 'MySQL'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Senior Full-Stack Developer',
                        'company'       => 'Visayas FinTech Systems',
                        'location'      => 'Bacolod City (Hybrid)',
                        'type'          => 'Full-time',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => null,
                        'description'   => 'Leads a 5-person product squad delivering payment settlement dashboards and PostgreSQL microservices.',
                        'skills'        => ['Laravel', 'React', 'TypeScript', 'PostgreSQL', 'Docker'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'Laravel', 'level' => 92, 'endorsed' => 6],
                    ['name' => 'React', 'level' => 88, 'endorsed' => 5],
                    ['name' => 'TypeScript', 'level' => 84, 'endorsed' => 4],
                    ['name' => 'PostgreSQL', 'level' => 86, 'endorsed' => 4],
                    ['name' => 'Docker', 'level' => 80, 'endorsed' => 3],
                    ['name' => 'REST API', 'level' => 90, 'endorsed' => 5],
                ],
                'projects' => [
                    [
                        'title'          => 'Barangay Smart Health & Immunization Ledger',
                        'description'    => 'BSIT Capstone project digitizing maternal and child immunization records across rural health units.',
                        'tech_stack'     => ['Laravel', 'Vue.js', 'MySQL', 'Tailwind CSS'],
                        'category'       => 'Academic Capstone',
                        'role'           => 'Lead Architect',
                        'date_completed' => 'Mar 2023',
                        'outcomes'       => 'Reduced clinic lookup time from 12 minutes to under 15 seconds.',
                    ],
                ],
                'achievements' => [
                    [
                        'title'         => 'AWS Certified Developer – Associate',
                        'description'   => 'Validated cloud application architecture, serverless APIs, and CI/CD pipelines.',
                        'type'          => 'certification',
                        'date'          => 'Oct 2024',
                        'issuer'        => 'Amazon Web Services',
                        'credential_id' => 'AWS-DEV-2024-8812',
                        'award_level'   => 'International Distinction',
                    ],
                ],
                'peo_survey' => [
                    'PEO 1' => ['score' => 5.0, 'evidence' => 'Promoted to Senior Full-Stack Developer leading enterprise fintech systems.'],
                    'PEO 2' => ['score' => 4.8, 'evidence' => 'Advanced from Junior Dev to Senior/Squad Lead within 2 years and earned AWS certification.'],
                    'PEO 3' => ['score' => 4.9, 'evidence' => 'Daily production use of Laravel, React, TypeScript, Docker, and PostgreSQL.'],
                ],
            ],
            [
                'first_name'          => 'Bianca',
                'middle_initial'      => 'R',
                'last_name'           => 'Salazar',
                'email'               => 'bianca.salazar.2223@chmsu.edu.ph',
                'slug'                => 'bianca-salazar',
                'birth_date'          => '2001-07-22',
                'phone'               => '+63 918 552 1902',
                'location'            => 'Talisay City, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'QA Engineering Lead',
                'work_preference'     => 'remote',
                'years_of_experience' => '3_to_5',
                'headline'            => 'QA Automation Lead & ISTQB Certified Tester | BSIT 2022-2023',
                'bio'                 => 'Software quality specialist focused on end-to-end Playwright automation, API regression suites, and release governance.',
                'ojt' => [
                    'company'          => 'Panay Cloud & QA Labs',
                    'supervisor'       => 'Clarissa Ong',
                    'supervisor_email' => 'clarissa.ong@panaycloud.ph',
                    'location'         => 'Iloilo / Remote',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.45',
                        'description' => 'Section A · Alijis Campus · Dean\'s Lister',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Panay Cloud & QA Labs',
                        'location'      => 'Remote',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Executed test plans and automated regression smoke tests for web portals.',
                        'skills'        => ['JavaScript', 'Git', 'SQL'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'QA Automation Engineer',
                        'company'       => 'Panay Cloud & QA Labs',
                        'location'      => 'Remote',
                        'type'          => 'Full-time',
                        'period_start'  => 'Aug 2023',
                        'period_end'    => 'Feb 2025',
                        'description'   => 'Built automated CI test suites covering checkout and authentication workflows.',
                        'skills'        => ['TypeScript', 'JavaScript', 'REST API', 'Git'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'QA Lead Engineer',
                        'company'       => 'MetroStack Solutions PH',
                        'location'      => 'Makati / Remote',
                        'type'          => 'Full-time',
                        'period_start'  => 'Mar 2025',
                        'period_end'    => null,
                        'description'   => 'Leads QA release gates, performance testing, and automated Playwright pipelines across 4 agile teams.',
                        'skills'        => ['TypeScript', 'Docker', 'REST API', 'Python', 'SQL'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'TypeScript', 'level' => 86, 'endorsed' => 4],
                    ['name' => 'JavaScript', 'level' => 88, 'endorsed' => 5],
                    ['name' => 'Python', 'level' => 78, 'endorsed' => 3],
                    ['name' => 'SQL', 'level' => 84, 'endorsed' => 4],
                    ['name' => 'REST API', 'level' => 89, 'endorsed' => 5],
                    ['name' => 'Docker', 'level' => 76, 'endorsed' => 2],
                ],
                'projects' => [
                    [
                        'title'          => 'Automated API & UI Regression Harness',
                        'description'    => 'Modular Playwright + GitHub Actions test framework verifying role-based access and payment edge cases.',
                        'tech_stack'     => ['TypeScript', 'Node.js', 'Docker'],
                        'category'       => 'Personal / Open Source',
                        'role'           => 'Solo Developer',
                        'date_completed' => 'Nov 2024',
                        'outcomes'       => 'Caught 94% of pre-release regressions before staging sign-off.',
                    ],
                ],
                'achievements' => [
                    [
                        'title'         => 'ISTQB Certified Tester Foundation Level (CTFL)',
                        'description'   => 'International software testing and quality engineering certification.',
                        'type'          => 'certification',
                        'date'          => 'Jun 2024',
                        'issuer'        => 'ISTQB',
                        'credential_id' => 'ISTQB-CTFL-240691',
                        'award_level'   => 'International Distinction',
                    ],
                ],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.8, 'evidence' => 'Working full-time as QA Lead Engineer in software delivery.'],
                    'PEO 2' => ['score' => 4.7, 'evidence' => 'Promoted to QA Lead and attained ISTQB CTFL certification.'],
                    'PEO 3' => ['score' => 4.6, 'evidence' => 'Strong match with automated testing, API validation, and CI/CD standards.'],
                ],
            ],
            [
                'first_name'          => 'Cedric',
                'middle_initial'      => 'L',
                'last_name'           => 'Navarro',
                'email'               => 'cedric.navarro.2223@chmsu.edu.ph',
                'slug'                => 'cedric-navarro',
                'birth_date'          => '2000-11-08',
                'phone'               => '+63 919 304 5511',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Cloud & DevOps Engineer',
                'work_preference'     => 'hybrid',
                'years_of_experience' => '3_to_5',
                'headline'            => 'Cloud Infrastructure & DevOps Engineer (AWS / Linux) | BSIT 2022-2023',
                'bio'                 => 'Infrastructure engineer managing containerized workloads, Linux servers, and zero-downtime cloud deployments.',
                'ojt' => [
                    'company'          => 'Bacolod Fiber & Data Corp.',
                    'supervisor'       => 'Engr. Dante Ramos',
                    'supervisor_email' => 'dante.ramos@bacolodfiber.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.52',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Bacolod Fiber & Data Corp.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Assisted network operations team with VLAN configuration, Linux server backups, and monitoring.',
                        'skills'        => ['Linux', 'Bash / Shell', 'Networking'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Systems Administrator',
                        'company'       => 'Bacolod Fiber & Data Corp.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Jul 2023',
                        'period_end'    => 'Jan 2025',
                        'description'   => 'Managed Nginx reverse proxies, automated PostgreSQL snapshots, and internal VPN infrastructure.',
                        'skills'        => ['Linux', 'Docker', 'PostgreSQL', 'Bash / Shell'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'DevOps & Cloud Engineer',
                        'company'       => 'CebuTech Cloud Ventures',
                        'location'      => 'Cebu / Hybrid',
                        'type'          => 'Full-time',
                        'period_start'  => 'Feb 2025',
                        'period_end'    => null,
                        'description'   => 'Automates AWS ECS clusters, Terraform provisioning, and observability alerts for regional clients.',
                        'skills'        => ['AWS', 'Docker', 'Linux', 'Python', 'Git'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'AWS', 'level' => 87, 'endorsed' => 4],
                    ['name' => 'Docker', 'level' => 90, 'endorsed' => 5],
                    ['name' => 'Linux', 'level' => 91, 'endorsed' => 5],
                    ['name' => 'Python', 'level' => 79, 'endorsed' => 3],
                    ['name' => 'PostgreSQL', 'level' => 82, 'endorsed' => 3],
                    ['name' => 'Git', 'level' => 88, 'endorsed' => 4],
                ],
                'projects' => [
                    [
                        'title'          => 'Campus Bandwidth & Latency Telemetry Monitor',
                        'description'    => 'Prometheus + Grafana observability stack tracking switch uptime and packet loss across labs.',
                        'tech_stack'     => ['Docker', 'Linux', 'Python'],
                        'category'       => 'Internship / OJT',
                        'role'           => 'DevOps / Cloud Engineer',
                        'date_completed' => 'Apr 2023',
                        'outcomes'       => 'Reduced mean time to detect WAN outages by 65%.',
                    ],
                ],
                'achievements' => [
                    [
                        'title'         => 'Cisco Certified Network Associate (CCNA)',
                        'description'   => 'Routing, switching, IP connectivity, and network security fundamentals.',
                        'type'          => 'certification',
                        'date'          => 'Sep 2023',
                        'issuer'        => 'Cisco',
                        'credential_id' => 'CSCO-14492011',
                        'award_level'   => 'International Distinction',
                    ],
                ],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.9, 'evidence' => 'Employed in cloud infrastructure & DevOps engineering directly aligned with BSIT.'],
                    'PEO 2' => ['score' => 4.5, 'evidence' => 'Progressed from Systems Admin to DevOps Engineer; holds CCNA credential.'],
                    'PEO 3' => ['score' => 4.8, 'evidence' => 'AWS, Docker, and Linux competencies directly serve cloud operations.'],
                ],
            ],
            [
                'first_name'          => 'Danica',
                'middle_initial'      => 'P',
                'last_name'           => 'Magsaysay',
                'email'               => 'danica.magsaysay.2223@chmsu.edu.ph',
                'slug'                => 'danica-magsaysay',
                'birth_date'          => '2001-05-19',
                'phone'               => '+63 920 811 2340',
                'location'            => 'Silay City, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Data & BI Analyst',
                'work_preference'     => 'hybrid',
                'years_of_experience' => '3_to_5',
                'headline'            => 'Data Analyst & MIT Graduate Student | BSIT 2022-2023',
                'bio'                 => 'Data analyst translating operational datasets into executive KPI dashboards while pursuing a Master in Information Technology.',
                'ojt' => [
                    'company'          => 'Negros AgriData Cooperative',
                    'supervisor'       => 'Lorna Villanueva',
                    'supervisor_email' => 'lorna.v@agridata.ph',
                    'location'         => 'Silay City, Philippines',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.41',
                        'description' => 'Section A · Alijis Campus',
                    ],
                    [
                        'school'      => 'University of St. La Salle',
                        'degree'      => 'Master in Information Technology (MIT)',
                        'year_start'  => 2024,
                        'year_end'    => 2026,
                        'gpa'         => '1.25',
                        'description' => 'Postgraduate concentration in Applied Data Analytics',
                        'is_current'  => true,
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Negros AgriData Cooperative',
                        'location'      => 'Silay City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Cleaned harvest yield CSVs and built SQL reporting views.',
                        'skills'        => ['SQL', 'Python', 'MySQL'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Data Analyst',
                        'company'       => 'Western Visayas Retail Group',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Sep 2023',
                        'period_end'    => null,
                        'description'   => 'Owns ETL pipelines, PostgreSQL analytical marts, and Python demand forecasting scripts.',
                        'skills'        => ['Python', 'SQL', 'PostgreSQL', 'MySQL'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'Python', 'level' => 88, 'endorsed' => 5],
                    ['name' => 'SQL', 'level' => 92, 'endorsed' => 6],
                    ['name' => 'PostgreSQL', 'level' => 85, 'endorsed' => 4],
                    ['name' => 'MySQL', 'level' => 86, 'endorsed' => 4],
                    ['name' => 'JavaScript', 'level' => 75, 'endorsed' => 2],
                ],
                'projects' => [
                    [
                        'title'          => 'Regional Retail Demand Forecasting Engine',
                        'description'    => 'Python time-series forecasting pipeline predicting SKU stockouts across 18 branches.',
                        'tech_stack'     => ['Python', 'PostgreSQL', 'SQL'],
                        'category'       => 'Research / Publication',
                        'role'           => 'Solo Developer',
                        'date_completed' => 'May 2025',
                        'outcomes'       => 'Improved inventory replenishment accuracy by 21%.',
                    ],
                ],
                'achievements' => [
                    [
                        'title'         => 'Civil Service Professional Eligibility',
                        'description'   => 'Passed Career Service Examination – Professional Level.',
                        'type'          => 'certification',
                        'date'          => 'Aug 2023',
                        'issuer'        => 'Civil Service Commission (CSC)',
                        'credential_id' => 'CSC-PRO-2023-6104',
                        'award_level'   => 'National Level',
                    ],
                ],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.7, 'evidence' => 'Practicing Data Analyst building enterprise SQL/Python analytics.'],
                    'PEO 2' => ['score' => 4.6, 'evidence' => 'Pursuing Master in Information Technology alongside Civil Service eligibility.'],
                    'PEO 3' => ['score' => 4.8, 'evidence' => 'SQL, Python, and relational modeling directly align with analytics industry demand.'],
                ],
            ],
            [
                'first_name'          => 'Emmanuel',
                'middle_initial'      => 'D',
                'last_name'           => 'Soriano',
                'email'               => 'emmanuel.soriano.2223@chmsu.edu.ph',
                'slug'                => 'emmanuel-soriano',
                'birth_date'          => '2001-01-29',
                'phone'               => '+63 916 742 9012',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'freelance',
                'desired_job_title'   => 'Principal Digital Solutions Consultant',
                'work_preference'     => 'remote',
                'years_of_experience' => '3_to_5',
                'headline'            => 'Founder & Full-Stack Web Consultant | BSIT 2022-2023',
                'bio'                 => 'Independent software consultant and founder of a boutique web studio building custom booking and inventory systems for SMEs.',
                'ojt' => [
                    'company'          => 'Hilado Tech Guild',
                    'supervisor'       => 'Ramon Mercado',
                    'supervisor_email' => 'ramon@hiladotech.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.58',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Hilado Tech Guild',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Built client landing pages and WooCommerce/Laravel integrations.',
                        'skills'        => ['PHP', 'Laravel', 'JavaScript', 'Tailwind CSS'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Founder & Lead Web Consultant',
                        'company'       => 'Soriano Digital Studio',
                        'location'      => 'Bacolod City (Remote)',
                        'type'          => 'Freelance',
                        'period_start'  => 'Aug 2023',
                        'period_end'    => null,
                        'description'   => 'Delivers bespoke Laravel + Vue/React web applications, POS portals, and cloud hosting for 14 regional SMEs.',
                        'skills'        => ['Laravel', 'PHP', 'React', 'MySQL', 'Tailwind CSS'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'PHP', 'level' => 90, 'endorsed' => 5],
                    ['name' => 'Laravel', 'level' => 91, 'endorsed' => 6],
                    ['name' => 'React', 'level' => 83, 'endorsed' => 3],
                    ['name' => 'MySQL', 'level' => 87, 'endorsed' => 4],
                    ['name' => 'Tailwind CSS', 'level' => 89, 'endorsed' => 4],
                    ['name' => 'Git', 'level' => 85, 'endorsed' => 3],
                ],
                'projects' => [
                    [
                        'title'          => 'Multi-Branch Clinic Appointment & Billing SaaS',
                        'description'    => 'Cloud-hosted scheduling, EMR summary, and invoice system used by 3 dental clinics in Negros.',
                        'tech_stack'     => ['Laravel', 'React', 'MySQL', 'Tailwind CSS'],
                        'category'       => 'Client / Freelance',
                        'role'           => 'Lead Architect',
                        'date_completed' => 'Feb 2025',
                        'outcomes'       => 'Handles 1,500+ monthly patient bookings with automated SMS reminders.',
                    ],
                ],
                'achievements' => [
                    [
                        'title'         => 'DICT Philippine Startup Challenge Regional Finalist',
                        'description'   => 'Recognized for SME cloud digitization platform prototype.',
                        'type'          => 'competition',
                        'date'          => 'Nov 2023',
                        'issuer'        => 'DICT Region VI',
                        'award_level'   => 'Regional / Provincial',
                    ],
                ],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.8, 'evidence' => 'Operating an IT consulting & custom software development studio.'],
                    'PEO 2' => ['score' => 4.9, 'evidence' => 'Founded Soriano Digital Studio serving 14 active SME clients.'],
                    'PEO 3' => ['score' => 4.6, 'evidence' => 'Full-stack Laravel/React skills directly deliver client software.'],
                ],
            ],
            [
                'first_name'          => 'Fatima',
                'middle_initial'      => 'C',
                'last_name'           => 'Alvarez',
                'email'               => 'fatima.alvarez.2223@chmsu.edu.ph',
                'slug'                => 'fatima-alvarez',
                'birth_date'          => '2001-09-03',
                'phone'               => '+63 917 620 4418',
                'location'            => 'Bago City, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'UI/UX & Frontend Engineer',
                'work_preference'     => 'remote',
                'years_of_experience' => '3_to_5',
                'headline'            => 'Frontend & UI/UX Engineer (Vue / React) | BSIT 2022-2023',
                'bio'                 => 'Design-minded frontend engineer building accessible component libraries and responsive web applications.',
                'ojt' => [
                    'company'          => 'Visayas Creative Interactive',
                    'supervisor'       => 'Trina Locsin',
                    'supervisor_email' => 'trina@visayascreative.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.49',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Visayas Creative Interactive',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Converted Figma design systems into responsive HTML/CSS/Vue components.',
                        'skills'        => ['Vue.js', 'Tailwind CSS', 'JavaScript'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Frontend Software Engineer',
                        'company'       => 'Manila SaaS Collective',
                        'location'      => 'Remote',
                        'type'          => 'Full-time',
                        'period_start'  => 'Oct 2023',
                        'period_end'    => null,
                        'description'   => 'Develops enterprise HR analytics dashboards and accessible design tokens in React and TypeScript.',
                        'skills'        => ['React', 'TypeScript', 'Tailwind CSS', 'JavaScript', 'Git'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'React', 'level' => 90, 'endorsed' => 5],
                    ['name' => 'Vue.js', 'level' => 86, 'endorsed' => 4],
                    ['name' => 'TypeScript', 'level' => 84, 'endorsed' => 4],
                    ['name' => 'JavaScript', 'level' => 91, 'endorsed' => 5],
                    ['name' => 'Tailwind CSS', 'level' => 93, 'endorsed' => 6],
                ],
                'projects' => [
                    [
                        'title'          => 'CHMSU Student Org Portal UI Kit',
                        'description'    => 'Accessible WCAG-AA component library with dark mode and printable forms.',
                        'tech_stack'     => ['React', 'TypeScript', 'Tailwind CSS'],
                        'category'       => 'Personal / Open Source',
                        'role'           => 'UI/UX Designer',
                        'date_completed' => 'Aug 2024',
                        'outcomes'       => 'Adopted across 3 campus web micro-apps.',
                    ],
                ],
                'achievements' => [
                    [
                        'title'         => 'Google UX Design Professional Certificate',
                        'description'   => 'End-to-end UX research, wireframing, prototyping, and usability testing.',
                        'type'          => 'certification',
                        'date'          => 'Feb 2024',
                        'issuer'        => 'Google / Coursera',
                        'credential_id' => 'GUX-2024-3910',
                        'award_level'   => 'International Distinction',
                    ],
                ],
                'peo_survey' => null, // Intentionally left to automated heuristic scoring for realistic survey mix
            ],
            [
                'first_name'          => 'Gerald',
                'middle_initial'      => 'T',
                'last_name'           => 'Ocampo',
                'email'               => 'gerald.ocampo.2223@chmsu.edu.ph',
                'slug'                => 'gerald-ocampo',
                'birth_date'          => '2001-06-11',
                'phone'               => '+63 915 289 7734',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Mobile App Developer (Flutter)',
                'work_preference'     => 'onsite',
                'years_of_experience' => '3_to_5',
                'headline'            => 'Mobile App Developer (Flutter & Firebase) | BSIT 2022-2023',
                'bio'                 => 'Cross-platform mobile engineer building offline-first logistics and field-service Android/iOS apps.',
                'ojt' => [
                    'company'          => 'Negros Logistics Tech',
                    'supervisor'       => 'Kenneth Uy',
                    'supervisor_email' => 'kenneth.uy@negroslogitech.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.65',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Negros Logistics Tech',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Prototyped driver dispatch tracking module in Flutter.',
                        'skills'        => ['Flutter', 'Dart', 'Firebase'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Mobile Application Developer',
                        'company'       => 'Negros Logistics Tech',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Jul 2023',
                        'period_end'    => null,
                        'description'   => 'Maintains production courier & proof-of-delivery Flutter apps with 5,000+ daily active drivers.',
                        'skills'        => ['Flutter', 'Dart', 'Firebase', 'REST API', 'Git'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'Flutter', 'level' => 91, 'endorsed' => 5],
                    ['name' => 'Dart', 'level' => 89, 'endorsed' => 4],
                    ['name' => 'Firebase', 'level' => 84, 'endorsed' => 3],
                    ['name' => 'REST API', 'level' => 85, 'endorsed' => 4],
                    ['name' => 'Git', 'level' => 82, 'endorsed' => 3],
                ],
                'projects' => [
                    [
                        'title'          => 'Offline-First Parcel POD Mobile App',
                        'description'    => 'SQLite-backed Flutter delivery confirmation app with signature capture and GPS stamping.',
                        'tech_stack'     => ['Flutter', 'Dart', 'Firebase'],
                        'category'       => 'Internship / OJT',
                        'role'           => 'Mobile App Developer',
                        'date_completed' => 'May 2023',
                        'outcomes'       => 'Cut missed delivery sync failures to <0.5% in low-signal provincial routes.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.6, 'evidence' => 'Full-time Mobile Application Developer absorbed directly from OJT host.'],
                    'PEO 2' => ['score' => 3.9, 'evidence' => 'Owns core mobile product release cycle for provincial logistics.'],
                    'PEO 3' => ['score' => 4.4, 'evidence' => 'Strong match in Flutter, mobile APIs, and offline sync patterns.'],
                ],
            ],
            [
                'first_name'          => 'Hazel',
                'middle_initial'      => 'G',
                'last_name'           => 'Castillo',
                'email'               => 'hazel.castillo.2223@chmsu.edu.ph',
                'slug'                => 'hazel-castillo',
                'birth_date'          => '2001-04-27',
                'phone'               => '+63 917 905 3317',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'IT Support & Operations Specialist',
                'work_preference'     => 'onsite',
                'years_of_experience' => '3_to_5',
                'headline'            => 'Technical Account & BPO Operations Specialist | BSIT 2022-2023',
                'bio'                 => 'BSIT graduate working in enterprise SaaS customer operations and Tier-2 escalation management.',
                'ojt' => [
                    'company'          => 'CHMSU MIS Office',
                    'supervisor'       => 'Engr. Noel Javelosa',
                    'supervisor_email' => 'mis@chmsu.edu.ph',
                    'location'         => 'Talisay City, Philippines',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.78',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'CHMSU MIS Office',
                        'location'      => 'Talisay City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Assisted faculty and students with enrollment portal troubleshooting and workstation imaging.',
                        'skills'        => ['HTML', 'CSS', 'SQL'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'BPO Customer Operations Representative',
                        'company'       => 'Negros Global Contact Center',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Aug 2023',
                        'period_end'    => null,
                        'description'   => 'Handles billing escalations, CRM ticket resolution, and client onboarding workflows for North American accounts.',
                        'skills'        => ['SQL', 'Communication'],
                        'is_current'    => true,
                        'is_it_related' => false,
                    ],
                ],
                'skills' => [
                    ['name' => 'HTML', 'level' => 80, 'endorsed' => 2],
                    ['name' => 'CSS', 'level' => 78, 'endorsed' => 2],
                    ['name' => 'SQL', 'level' => 72, 'endorsed' => 2],
                    ['name' => 'JavaScript', 'level' => 68, 'endorsed' => 1],
                ],
                'projects' => [
                    [
                        'title'          => 'Student Helpdesk Ticketing Prototype',
                        'description'    => 'Web-based issue tracking interface for campus lab hardware repairs.',
                        'tech_stack'     => ['PHP', 'MySQL', 'Bootstrap'],
                        'category'       => 'Academic Capstone',
                        'role'           => 'Frontend Developer',
                        'date_completed' => 'Mar 2023',
                        'outcomes'       => 'Streamlined lab ticket logging during campus defense.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => null,
            ],
            [
                'first_name'          => 'Ivan',
                'middle_initial'      => 'B',
                'last_name'           => 'Tolentino',
                'email'               => 'ivan.tolentino.2223@chmsu.edu.ph',
                'slug'                => 'ivan-tolentino',
                'birth_date'          => '2000-12-18',
                'phone'               => '+63 921 440 6129',
                'location'            => 'Murcia, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Operations & Administrative Coordinator',
                'work_preference'     => 'onsite',
                'years_of_experience' => '3_to_5',
                'headline'            => 'Supply Chain & ERP Inventory Coordinator | BSIT 2022-2023',
                'bio'                 => 'Coordinates warehouse inventory audits, vendor procurement, and spreadsheet reporting for regional distributors.',
                'ojt' => [
                    'company'          => 'Negros Occidental Provincial Capitol ICT',
                    'supervisor'       => 'Engr. Allan Perez',
                    'supervisor_email' => 'ict@negros-occ.gov.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.92',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Negros Occidental Provincial Capitol ICT',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Supported document digitization and LAN cable termination.',
                        'skills'        => ['SQL', 'HTML', 'CSS'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Logistics & Sales Coordinator',
                        'company'       => 'Panay Consumer Distribution Inc.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Oct 2023',
                        'period_end'    => null,
                        'description'   => 'Oversees fleet dispatch schedules, purchase orders, and distributor reconciliations.',
                        'skills'        => ['SQL', 'MySQL'],
                        'is_current'    => true,
                        'is_it_related' => false,
                    ],
                ],
                'skills' => [
                    ['name' => 'MySQL', 'level' => 75, 'endorsed' => 2],
                    ['name' => 'PHP', 'level' => 70, 'endorsed' => 1],
                    ['name' => 'HTML', 'level' => 82, 'endorsed' => 2],
                    ['name' => 'CSS', 'level' => 78, 'endorsed' => 1],
                ],
                'projects' => [
                    [
                        'title'          => 'Provincial Document Routing Prototype',
                        'description'    => 'QR-coded inter-office memo tracking prototype.',
                        'tech_stack'     => ['PHP', 'MySQL', 'Bootstrap'],
                        'category'       => 'Academic Capstone',
                        'role'           => 'Backend / API Engineer',
                        'date_completed' => 'Mar 2023',
                        'outcomes'       => 'Demonstrated barcode tracking for 200+ sample records.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => [
                    'PEO 1' => ['score' => 2.8, 'evidence' => 'Currently working in logistics/sales coordination outside core software roles.'],
                    'PEO 2' => ['score' => 3.2, 'evidence' => 'Progressed to regional branch coordinator overseeing 12 routes.'],
                    'PEO 3' => ['score' => 3.4, 'evidence' => 'Applies database/spreadsheet automation in daily logistics reporting.'],
                ],
            ],
            [
                'first_name'          => 'Jasmine',
                'middle_initial'      => 'E',
                'last_name'           => 'Dela Cruz',
                'email'               => 'jasmine.delacruz.2223@chmsu.edu.ph',
                'slug'                => 'jasmine-delacruz',
                'birth_date'          => '2001-08-05',
                'phone'               => '+63 917 311 8405',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2022-2023',
                'graduated_at'        => '2023-05-26',
                'employment_status'   => 'looking',
                'desired_job_title'   => 'Junior Software Developer',
                'work_preference'     => 'hybrid',
                'years_of_experience' => '1_to_3',
                'headline'            => 'Backend PHP / Laravel Developer (Open to Opportunities) | BSIT 2022-2023',
                'bio'                 => 'Backend developer with 2 years of experience building inventory and HR modules; currently seeking a full-time engineering role.',
                'ojt' => [
                    'company'          => 'Bacolod WebWorks Corp.',
                    'supervisor'       => 'Grace Chua',
                    'supervisor_email' => 'grace@webworks.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2023-01-16',
                    'end_date'         => '2023-05-05',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2019,
                        'year_end'    => 2023,
                        'gpa'         => '1.60',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Bacolod WebWorks Corp.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2023',
                        'period_end'    => 'May 2023',
                        'description'   => 'Developed CRUD endpoints and Blade/Vue admin screens for client CMS projects.',
                        'skills'        => ['PHP', 'Laravel', 'MySQL'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Junior PHP Developer',
                        'company'       => 'Bacolod WebWorks Corp.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Aug 2023',
                        'period_end'    => 'Oct 2025',
                        'description'   => 'Built payroll deductions and BIR report generators for regional SME clients before company restructuring.',
                        'skills'        => ['PHP', 'Laravel', 'MySQL', 'REST API', 'Git'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'PHP', 'level' => 86, 'endorsed' => 4],
                    ['name' => 'Laravel', 'level' => 85, 'endorsed' => 4],
                    ['name' => 'MySQL', 'level' => 83, 'endorsed' => 3],
                    ['name' => 'REST API', 'level' => 80, 'endorsed' => 3],
                    ['name' => 'Git', 'level' => 82, 'endorsed' => 3],
                ],
                'projects' => [
                    [
                        'title'          => 'SME Payroll & Attendance Export Module',
                        'description'    => 'Automated DTR overtime computation and CSV/PDF payslip batch generator.',
                        'tech_stack'     => ['PHP', 'Laravel', 'MySQL'],
                        'category'       => 'Personal / Open Source',
                        'role'           => 'Backend / API Engineer',
                        'date_completed' => 'Sep 2025',
                        'outcomes'       => 'Processes 500 employee timesheets in under 2 seconds.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => null,
            ],
        ];
    }

    private function batch2024_2025(): array
    {
        return [
            [
                'first_name'          => 'Jericho',
                'middle_initial'      => 'A',
                'last_name'           => 'Fernandez',
                'email'               => 'jericho.fernandez.2425@chmsu.edu.ph',
                'slug'                => 'jericho-fernandez',
                'birth_date'          => '2003-02-14',
                'phone'               => '+63 917 812 1104',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Full-Stack Software Developer',
                'work_preference'     => 'hybrid',
                'years_of_experience' => '1_to_3',
                'headline'            => 'Full-Stack Developer (Laravel & React) | BSIT 2024-2025',
                'bio'                 => 'BSIT Section A Magna Cum Laude graduate building production web portals with Laravel, PostgreSQL, and React.',
                'ojt' => [
                    'company'          => 'Visayas FinTech Systems',
                    'supervisor'       => 'Adrian Villanueva',
                    'supervisor_email' => 'adrian@visayasfintech.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.22 (Magna Cum Laude)',
                        'description' => 'Section A · Alijis Campus · Best in Capstone Awardee',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Visayas FinTech Systems',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Implemented merchant settlement filters and PDF audit exports.',
                        'skills'        => ['Laravel', 'React', 'PostgreSQL'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Junior Full-Stack Developer',
                        'company'       => 'Visayas FinTech Systems',
                        'location'      => 'Bacolod City (Hybrid)',
                        'type'          => 'Full-time',
                        'period_start'  => 'Jul 2025',
                        'period_end'    => null,
                        'description'   => 'Develops API integrations, webhook consumers, and React analytics views.',
                        'skills'        => ['Laravel', 'React', 'TypeScript', 'PostgreSQL', 'Git'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'Laravel', 'level' => 89, 'endorsed' => 5],
                    ['name' => 'React', 'level' => 87, 'endorsed' => 4],
                    ['name' => 'TypeScript', 'level' => 82, 'endorsed' => 3],
                    ['name' => 'PostgreSQL', 'level' => 85, 'endorsed' => 4],
                    ['name' => 'Docker', 'level' => 78, 'endorsed' => 2],
                    ['name' => 'Git', 'level' => 88, 'endorsed' => 4],
                ],
                'projects' => [
                    [
                        'title'          => 'AI-Assisted Crop Disease Triage & Extension App',
                        'description'    => 'Award-winning BSIT Capstone helping Negros sugarcane farmers detect leaf blight via mobile camera.',
                        'tech_stack'     => ['Python', 'Laravel', 'React', 'PostgreSQL'],
                        'category'       => 'Academic Capstone',
                        'role'           => 'Full-Stack Developer',
                        'date_completed' => 'Apr 2025',
                        'outcomes'       => 'Awarded Best in Capstone 2025 with 91% validation accuracy.',
                    ],
                ],
                'achievements' => [
                    [
                        'title'         => 'Best in Capstone Project — BSIT 2025',
                        'description'   => 'Top-ranked senior thesis system across all BSIT Section A-D cohorts.',
                        'type'          => 'academic',
                        'date'          => 'May 2025',
                        'issuer'        => 'CHMSU College of Computer Studies',
                        'award_level'   => 'College / Departmental Award',
                    ],
                    [
                        'title'         => 'DICT Cybersecurity & Cloud Fundamentals',
                        'description'   => 'Completed national certification track on secure web deployment.',
                        'type'          => 'certification',
                        'date'          => 'Aug 2025',
                        'issuer'        => 'DICT Philippines',
                        'credential_id' => 'DICT-CYB-2025-1102',
                        'award_level'   => 'National Level',
                    ],
                ],
                'peo_survey' => [
                    'PEO 1' => ['score' => 5.0, 'evidence' => 'Absorbed full-time as Junior Full-Stack Developer within 6 weeks of graduation.'],
                    'PEO 2' => ['score' => 4.4, 'evidence' => 'Completed DICT national certification and graduated Magna Cum Laude.'],
                    'PEO 3' => ['score' => 4.9, 'evidence' => 'Directly applies Laravel, React, TypeScript, and PostgreSQL in production.'],
                ],
            ],
            [
                'first_name'          => 'Kyla',
                'middle_initial'      => 'S',
                'last_name'           => 'Bautista',
                'email'               => 'kyla.bautista.2425@chmsu.edu.ph',
                'slug'                => 'kyla-bautista',
                'birth_date'          => '2003-06-30',
                'phone'               => '+63 918 220 7651',
                'location'            => 'Talisay City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Frontend Developer (React / Next.js)',
                'work_preference'     => 'remote',
                'years_of_experience' => '1_to_3',
                'headline'            => 'Frontend Engineer (React & Next.js) | BSIT 2024-2025',
                'bio'                 => 'Builds fast, responsive Next.js web interfaces and interactive charts for SaaS teams.',
                'ojt' => [
                    'company'          => 'Manila SaaS Collective',
                    'supervisor'       => 'Fatima Alvarez',
                    'supervisor_email' => 'fatima@manilasaas.ph',
                    'location'         => 'Remote',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.36 (Cum Laude)',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Manila SaaS Collective',
                        'location'      => 'Remote',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Built reusable React table pagination and accessible modal dialogs.',
                        'skills'        => ['React', 'Tailwind CSS', 'JavaScript'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Frontend Developer',
                        'company'       => 'Kestrel Digital Labs',
                        'location'      => 'Remote',
                        'type'          => 'Full-time',
                        'period_start'  => 'Aug 2025',
                        'period_end'    => null,
                        'description'   => 'Ships Next.js storefront components, API state caching, and Lighthouse performance optimizations.',
                        'skills'        => ['React', 'Next.js', 'TypeScript', 'Tailwind CSS', 'Git'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'React', 'level' => 90, 'endorsed' => 5],
                    ['name' => 'Next.js', 'level' => 84, 'endorsed' => 3],
                    ['name' => 'TypeScript', 'level' => 81, 'endorsed' => 3],
                    ['name' => 'Tailwind CSS', 'level' => 91, 'endorsed' => 5],
                    ['name' => 'JavaScript', 'level' => 89, 'endorsed' => 4],
                ],
                'projects' => [
                    [
                        'title'          => 'CHMSU Digital Portfolio Showcase',
                        'description'    => 'Responsive static-generated student project showcase with filterable tech tags.',
                        'tech_stack'     => ['Next.js', 'React', 'Tailwind CSS'],
                        'category'       => 'Personal / Open Source',
                        'role'           => 'Frontend Developer',
                        'date_completed' => 'Jun 2025',
                        'outcomes'       => 'Achieved 99 Lighthouse performance score.',
                    ],
                ],
                'achievements' => [
                    [
                        'title'         => 'Meta Front-End Developer Certificate',
                        'description'   => 'Advanced React patterns, accessibility, and automated UI testing.',
                        'type'          => 'certification',
                        'date'          => 'Sep 2025',
                        'issuer'        => 'Meta / Coursera',
                        'credential_id' => 'META-FE-2025-5031',
                        'award_level'   => 'International Distinction',
                    ],
                ],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.8, 'evidence' => 'Employed full-time as Frontend Developer building Next.js web platforms.'],
                    'PEO 2' => ['score' => 4.2, 'evidence' => 'Earned Meta Front-End Developer certification post-graduation.'],
                    'PEO 3' => ['score' => 4.7, 'evidence' => 'Modern React/TypeScript/Tailwind stack aligns closely with remote job demand.'],
                ],
            ],
            [
                'first_name'          => 'Lorenzo',
                'middle_initial'      => 'V',
                'last_name'           => 'Magbanua',
                'email'               => 'lorenzo.magbanua.2425@chmsu.edu.ph',
                'slug'                => 'lorenzo-magbanua',
                'birth_date'          => '2003-04-09',
                'phone'               => '+63 919 601 8890',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Backend Engineer (Node.js / Laravel)',
                'work_preference'     => 'hybrid',
                'years_of_experience' => '1_to_3',
                'headline'            => 'Backend API Developer (Node.js & PostgreSQL) | BSIT 2024-2025',
                'bio'                 => 'Backend software developer focused on RESTful microservices, auth security, and relational query tuning.',
                'ojt' => [
                    'company'          => 'Negros Digital Solutions Inc.',
                    'supervisor'       => 'Engr. Marco Bautista',
                    'supervisor_email' => 'marco.bautista@negrosdigital.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.55',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Negros Digital Solutions Inc.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Assisted with webhook verification and SQL index optimization.',
                        'skills'        => ['Node.js', 'PostgreSQL', 'REST API'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Backend Developer',
                        'company'       => 'Iloilo Cloud Works',
                        'location'      => 'Iloilo / Hybrid',
                        'type'          => 'Full-time',
                        'period_start'  => 'Aug 2025',
                        'period_end'    => null,
                        'description'   => 'Builds Node.js + Express APIs, Redis queues, and PostgreSQL reporting endpoints.',
                        'skills'        => ['Node.js', 'Express.js', 'PostgreSQL', 'Docker', 'REST API'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'Node.js', 'level' => 87, 'endorsed' => 4],
                    ['name' => 'Express.js', 'level' => 84, 'endorsed' => 3],
                    ['name' => 'PostgreSQL', 'level' => 83, 'endorsed' => 4],
                    ['name' => 'REST API', 'level' => 88, 'endorsed' => 4],
                    ['name' => 'Docker', 'level' => 77, 'endorsed' => 2],
                ],
                'projects' => [
                    [
                        'title'          => 'Realtime Barangay Flood Telemetry API',
                        'description'    => 'MQTT-to-PostgreSQL ingestion service alerting barangay responders during typhoon surges.',
                        'tech_stack'     => ['Node.js', 'PostgreSQL', 'Docker'],
                        'category'       => 'Academic Capstone',
                        'role'           => 'Backend / API Engineer',
                        'date_completed' => 'Apr 2025',
                        'outcomes'       => 'Sustained 500 concurrent sensor updates/sec in load tests.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.7, 'evidence' => 'Working full-time as Backend Developer in cloud software services.'],
                    'PEO 2' => ['score' => 3.8, 'evidence' => 'Contributing to production microservices within first year of graduation.'],
                    'PEO 3' => ['score' => 4.6, 'evidence' => 'Strong proficiency in Node.js, REST APIs, and PostgreSQL.'],
                ],
            ],
            [
                'first_name'          => 'Mariel',
                'middle_initial'      => 'N',
                'last_name'           => 'Espino',
                'email'               => 'mariel.espino.2425@chmsu.edu.ph',
                'slug'                => 'mariel-espino',
                'birth_date'          => '2003-10-12',
                'phone'               => '+63 917 503 9921',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Junior Systems & Network Administrator',
                'work_preference'     => 'onsite',
                'years_of_experience' => '1_to_3',
                'headline'            => 'Systems & Network Administrator | BSIT 2024-2025',
                'bio'                 => 'Infrastructure technician managing enterprise Windows/Linux endpoints, firewall rules, and Active Directory policies.',
                'ojt' => [
                    'company'          => 'Bacolod Fiber & Data Corp.',
                    'supervisor'       => 'Engr. Dante Ramos',
                    'supervisor_email' => 'dante.ramos@bacolodfiber.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.62',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Bacolod Fiber & Data Corp.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Assisted NOC engineers with firewall logs and endpoint patch management.',
                        'skills'        => ['Linux', 'Bash / Shell', 'Networking'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Junior Systems & Network Administrator',
                        'company'       => 'Negros Medical Center IT',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Sep 2025',
                        'period_end'    => null,
                        'description'   => 'Maintains hospital HIS server uptime, daily encrypted backups, and 180+ clinical workstations.',
                        'skills'        => ['Linux', 'SQL', 'Bash / Shell', 'AWS'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'Linux', 'level' => 86, 'endorsed' => 4],
                    ['name' => 'Bash / Shell', 'level' => 80, 'endorsed' => 3],
                    ['name' => 'SQL', 'level' => 79, 'endorsed' => 3],
                    ['name' => 'AWS', 'level' => 75, 'endorsed' => 2],
                    ['name' => 'Git', 'level' => 78, 'endorsed' => 2],
                ],
                'projects' => [
                    [
                        'title'          => 'Automated Endpoint Patch Compliance Auditor',
                        'description'    => 'PowerShell & Python audit script flagging unpatched LAN workstations.',
                        'tech_stack'     => ['Python', 'Bash / Shell', 'SQL'],
                        'category'       => 'Personal / Open Source',
                        'role'           => 'Solo Developer',
                        'date_completed' => 'Nov 2025',
                        'outcomes'       => 'Improved monthly workstation patch compliance from 72% to 98%.',
                    ],
                ],
                'achievements' => [
                    [
                        'title'         => 'CompTIA Security+ (SY0-701)',
                        'description'   => 'Enterprise security operations, network hardening, and incident response.',
                        'type'          => 'certification',
                        'date'          => 'Nov 2025',
                        'issuer'        => 'CompTIA',
                        'credential_id' => 'COMP-SEC-701-9421',
                        'award_level'   => 'International Distinction',
                    ],
                ],
                'peo_survey' => null,
            ],
            [
                'first_name'          => 'Nathaniel',
                'middle_initial'      => 'K',
                'last_name'           => 'Dizon',
                'email'               => 'nathaniel.dizon.2425@chmsu.edu.ph',
                'slug'                => 'nathaniel-dizon',
                'birth_date'          => '2003-01-19',
                'phone'               => '+63 916 998 3102',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Junior QA & Automation Tester',
                'work_preference'     => 'hybrid',
                'years_of_experience' => '1_to_3',
                'headline'            => 'Junior QA Engineer (API & Regression Testing) | BSIT 2024-2025',
                'bio'                 => 'Detail-oriented QA engineer authoring Postman/Newman API assertions and Playwright browser test suites.',
                'ojt' => [
                    'company'          => 'Panay Cloud & QA Labs',
                    'supervisor'       => 'Bianca Salazar',
                    'supervisor_email' => 'bianca@panaycloud.ph',
                    'location'         => 'Remote',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.58',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Panay Cloud & QA Labs',
                        'location'      => 'Remote',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Wrote regression test cases and verified REST response schemas.',
                        'skills'        => ['JavaScript', 'REST API', 'SQL'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Junior QA Engineer',
                        'company'       => 'Panay Cloud & QA Labs',
                        'location'      => 'Remote',
                        'type'          => 'Full-time',
                        'period_start'  => 'Jul 2025',
                        'period_end'    => null,
                        'description'   => 'Executes automated Playwright smoke tests and tracks Jira defect triages.',
                        'skills'        => ['TypeScript', 'JavaScript', 'REST API', 'SQL', 'Git'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'JavaScript', 'level' => 83, 'endorsed' => 3],
                    ['name' => 'TypeScript', 'level' => 78, 'endorsed' => 2],
                    ['name' => 'REST API', 'level' => 85, 'endorsed' => 4],
                    ['name' => 'SQL', 'level' => 82, 'endorsed' => 3],
                    ['name' => 'Git', 'level' => 80, 'endorsed' => 3],
                ],
                'projects' => [
                    [
                        'title'          => 'E-Commerce Checkout Smoke Test Suite',
                        'description'    => 'Automated cart, voucher, and webhook verification suite.',
                        'tech_stack'     => ['TypeScript', 'Node.js'],
                        'category'       => 'Internship / OJT',
                        'role'           => 'Solo Developer',
                        'date_completed' => 'Apr 2025',
                        'outcomes'       => 'Reduced manual release sign-off from 4 hours to 18 minutes.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.6, 'evidence' => 'Employed full-time as Junior QA Engineer in software delivery.'],
                    'PEO 2' => ['score' => 3.7, 'evidence' => 'Rapidly transitioned from OJT trainee to full-time QA contributor.'],
                    'PEO 3' => ['score' => 4.5, 'evidence' => 'Test automation and API verification skills meet employer QA standards.'],
                ],
            ],
            [
                'first_name'          => 'Rafael',
                'middle_initial'      => 'J',
                'last_name'           => 'Mendoza',
                'email'               => 'rafael.mendoza.2425@chmsu.edu.ph',
                'slug'                => 'rafael-mendoza',
                'birth_date'          => '2003-05-04',
                'phone'               => '+63 920 411 6670',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'freelance',
                'desired_job_title'   => 'Freelance Web & WordPress/Laravel Developer',
                'work_preference'     => 'remote',
                'years_of_experience' => '1_to_3',
                'headline'            => 'Freelance Web Developer & UI Integrator | BSIT 2024-2025',
                'bio'                 => 'Independent web developer delivering fast marketing sites, custom Laravel booking forms, and SEO setups for local businesses.',
                'ojt' => [
                    'company'          => 'Hilado Tech Guild',
                    'supervisor'       => 'Ramon Mercado',
                    'supervisor_email' => 'ramon@hiladotech.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.70',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Hilado Tech Guild',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Built custom landing pages and Laravel contact/CRM workflows.',
                        'skills'        => ['PHP', 'Laravel', 'HTML/CSS', 'JavaScript'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Freelance Full-Stack Web Developer',
                        'company'       => 'Independent Consulting Practice',
                        'location'      => 'Bacolod City (Remote)',
                        'type'          => 'Freelance',
                        'period_start'  => 'Aug 2025',
                        'period_end'    => null,
                        'description'   => 'Builds custom inventory dashboards and booking portals for hospitality & retail SMEs.',
                        'skills'        => ['PHP', 'Laravel', 'JavaScript', 'MySQL', 'Tailwind CSS'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'PHP', 'level' => 84, 'endorsed' => 3],
                    ['name' => 'Laravel', 'level' => 83, 'endorsed' => 3],
                    ['name' => 'JavaScript', 'level' => 82, 'endorsed' => 3],
                    ['name' => 'MySQL', 'level' => 81, 'endorsed' => 2],
                    ['name' => 'Tailwind CSS', 'level' => 86, 'endorsed' => 4],
                ],
                'projects' => [
                    [
                        'title'          => 'Resort Cottage & Event Booking Portal',
                        'description'    => 'Calendar availability engine with GCash reference verification and PDF receipts.',
                        'tech_stack'     => ['Laravel', 'MySQL', 'Tailwind CSS'],
                        'category'       => 'Client / Freelance',
                        'role'           => 'Solo Developer',
                        'date_completed' => 'Oct 2025',
                        'outcomes'       => 'Cut manual Messenger booking errors for a Negros resort client.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.5, 'evidence' => 'Active freelance web developer serving commercial software clients.'],
                    'PEO 2' => ['score' => 4.2, 'evidence' => 'Established independent consulting practice within 4 months of graduating.'],
                    'PEO 3' => ['score' => 4.4, 'evidence' => 'Applies PHP, Laravel, MySQL, and frontend styling to real client projects.'],
                ],
            ],
            [
                'first_name'          => 'Samantha',
                'middle_initial'      => 'H',
                'last_name'           => 'Reyes',
                'email'               => 'samantha.reyes.2425@chmsu.edu.ph',
                'slug'                => 'samantha-reyes',
                'birth_date'          => '2003-11-17',
                'phone'               => '+63 917 349 2081',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Junior Data & Reporting Analyst',
                'work_preference'     => 'hybrid',
                'years_of_experience' => '1_to_3',
                'headline'            => 'Junior Data Analyst (SQL & Python) | BSIT 2024-2025',
                'bio'                 => 'Data-oriented BSIT graduate passionate about SQL optimization, Python ETL, and business intelligence dashboards.',
                'ojt' => [
                    'company'          => 'Negros AgriData Cooperative',
                    'supervisor'       => 'Lorna Villanueva',
                    'supervisor_email' => 'lorna.v@agridata.ph',
                    'location'         => 'Silay City, Philippines',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.44',
                        'description' => 'Section A · Alijis Campus · Dean\'s Lister',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Negros AgriData Cooperative',
                        'location'      => 'Silay City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Built weekly SQL aggregate reports and automated Python spreadsheet cleaning.',
                        'skills'        => ['SQL', 'Python', 'MySQL'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'Junior Data Analyst',
                        'company'       => 'Western Visayas Retail Group',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Sep 2025',
                        'period_end'    => null,
                        'description'   => 'Maintains SQL sales KPI views, SKU margin trackers, and Python anomaly reports.',
                        'skills'        => ['SQL', 'Python', 'PostgreSQL', 'MySQL'],
                        'is_current'    => true,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'SQL', 'level' => 88, 'endorsed' => 4],
                    ['name' => 'Python', 'level' => 84, 'endorsed' => 4],
                    ['name' => 'PostgreSQL', 'level' => 80, 'endorsed' => 3],
                    ['name' => 'MySQL', 'level' => 82, 'endorsed' => 3],
                    ['name' => 'Git', 'level' => 76, 'endorsed' => 2],
                ],
                'projects' => [
                    [
                        'title'          => 'Campus Energy & Lab Utilization Dashboard',
                        'description'    => 'Python + PostgreSQL visual analytics summarizing lab occupancy across semesters.',
                        'tech_stack'     => ['Python', 'PostgreSQL', 'SQL'],
                        'category'       => 'Academic Capstone',
                        'role'           => 'Backend / API Engineer',
                        'date_completed' => 'Apr 2025',
                        'outcomes'       => 'Identified 22% idle lab schedule blocks for reallocation.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => [
                    'PEO 1' => ['score' => 4.7, 'evidence' => 'Working as Junior Data Analyst directly aligned with computing curriculum.'],
                    'PEO 2' => ['score' => 3.8, 'evidence' => 'Building BI workflows across regional retail operations.'],
                    'PEO 3' => ['score' => 4.6, 'evidence' => 'SQL and Python competencies strongly matched employer analytics needs.'],
                ],
            ],
            [
                'first_name'          => 'Tristan',
                'middle_initial'      => 'G',
                'last_name'           => 'Valdez',
                'email'               => 'tristan.valdez.2425@chmsu.edu.ph',
                'slug'                => 'tristan-valdez',
                'birth_date'          => '2003-07-02',
                'phone'               => '+63 915 802 1456',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Technical Support & Customer Success',
                'work_preference'     => 'onsite',
                'years_of_experience' => '1_to_3',
                'headline'            => 'Customer Success & BPO Technical Associate | BSIT 2024-2025',
                'bio'                 => 'BSIT graduate supporting international SaaS users with onboarding, billing, and escalation triage.',
                'ojt' => [
                    'company'          => 'CHMSU MIS Office',
                    'supervisor'       => 'Engr. Noel Javelosa',
                    'supervisor_email' => 'mis@chmsu.edu.ph',
                    'location'         => 'Talisay City, Philippines',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.84',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'CHMSU MIS Office',
                        'location'      => 'Talisay City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Assisted campus staff with network printer setups and student portal account resets.',
                        'skills'        => ['HTML', 'CSS', 'SQL'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'BPO Customer Care Specialist',
                        'company'       => 'Negros Global Contact Center',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Sep 2025',
                        'period_end'    => null,
                        'description'   => 'Supports global retail subscribers via live chat and CRM case workflows.',
                        'skills'        => ['SQL', 'HTML'],
                        'is_current'    => true,
                        'is_it_related' => false,
                    ],
                ],
                'skills' => [
                    ['name' => 'HTML', 'level' => 81, 'endorsed' => 2],
                    ['name' => 'CSS', 'level' => 79, 'endorsed' => 2],
                    ['name' => 'SQL', 'level' => 74, 'endorsed' => 1],
                    ['name' => 'PHP', 'level' => 70, 'endorsed' => 1],
                ],
                'projects' => [
                    [
                        'title'          => 'Faculty Room Utilization Scheduler',
                        'description'    => 'Web calendar for reserving computer laboratories.',
                        'tech_stack'     => ['PHP', 'MySQL', 'Bootstrap'],
                        'category'       => 'Academic Capstone',
                        'role'           => 'Frontend Developer',
                        'date_completed' => 'Mar 2025',
                        'outcomes'       => 'Eliminated overlapping lab reservation conflicts in test runs.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => null,
            ],
            [
                'first_name'          => 'Vanessa',
                'middle_initial'      => 'M',
                'last_name'           => 'Gomez',
                'email'               => 'vanessa.gomez.2425@chmsu.edu.ph',
                'slug'                => 'vanessa-gomez',
                'birth_date'          => '2003-03-21',
                'phone'               => '+63 921 633 7890',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'employed',
                'desired_job_title'   => 'Digital Marketing & E-Commerce Coordinator',
                'work_preference'     => 'hybrid',
                'years_of_experience' => '1_to_3',
                'headline'            => 'E-Commerce Store Operations Coordinator | BSIT 2024-2025',
                'bio'                 => 'Manages online storefront merchandising, marketplace campaigns, and inventory sync for regional retail brands.',
                'ojt' => [
                    'company'          => 'Visayas Creative Interactive',
                    'supervisor'       => 'Trina Locsin',
                    'supervisor_email' => 'trina@visayascreative.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.72',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Visayas Creative Interactive',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Updated product catalog pages and tested responsive mobile layouts.',
                        'skills'        => ['HTML', 'CSS', 'JavaScript'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                    [
                        'role'          => 'E-Commerce Store Operations Coordinator',
                        'company'       => 'Negros Artisanal Market Co.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Full-time',
                        'period_start'  => 'Oct 2025',
                        'period_end'    => null,
                        'description'   => 'Oversees SKU listings, Shopee/Lazada promotions, and order fulfillment KPIs.',
                        'skills'        => ['HTML', 'CSS'],
                        'is_current'    => true,
                        'is_it_related' => false,
                    ],
                ],
                'skills' => [
                    ['name' => 'HTML', 'level' => 83, 'endorsed' => 3],
                    ['name' => 'CSS', 'level' => 82, 'endorsed' => 3],
                    ['name' => 'JavaScript', 'level' => 75, 'endorsed' => 2],
                    ['name' => 'Bootstrap', 'level' => 78, 'endorsed' => 2],
                ],
                'projects' => [
                    [
                        'title'          => 'Local Artisans Catalog Showcase',
                        'description'    => 'Responsive web catalog built for regional craft cooperatives.',
                        'tech_stack'     => ['HTML/CSS', 'JavaScript', 'Bootstrap'],
                        'category'       => 'Academic Capstone',
                        'role'           => 'UI/UX Designer',
                        'date_completed' => 'Apr 2025',
                        'outcomes'       => 'Showcased 40+ local vendor products with mobile-first design.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => [
                    'PEO 1' => ['score' => 3.0, 'evidence' => 'Currently in e-commerce operations rather than software engineering.'],
                    'PEO 2' => ['score' => 3.5, 'evidence' => 'Coordinates multi-channel digital retail operations.'],
                    'PEO 3' => ['score' => 3.6, 'evidence' => 'Web markup and analytics basics support digital merchandising.'],
                ],
            ],
            [
                'first_name'          => 'Xavier',
                'middle_initial'      => 'P',
                'last_name'           => 'Lim',
                'email'               => 'xavier.lim.2425@chmsu.edu.ph',
                'slug'                => 'xavier-lim',
                'birth_date'          => '2003-09-14',
                'phone'               => '+63 917 485 3392',
                'location'            => 'Bacolod City, Negros Occidental',
                'batch'               => '2024-2025',
                'graduated_at'        => '2025-05-23',
                'employment_status'   => 'looking',
                'desired_job_title'   => 'Junior Full-Stack Web Developer',
                'work_preference'     => 'hybrid',
                'years_of_experience' => 'fresh_graduate',
                'headline'            => 'BSIT 2024-2025 Graduate | Laravel, Vue.js & MySQL Developer',
                'bio'                 => 'Motivated BSIT Section A graduate actively seeking a Junior Web Developer or Software Engineer role.',
                'ojt' => [
                    'company'          => 'Bacolod WebWorks Corp.',
                    'supervisor'       => 'Grace Chua',
                    'supervisor_email' => 'grace@webworks.ph',
                    'location'         => 'Bacolod City, Philippines',
                    'start_date'       => '2025-01-13',
                    'end_date'         => '2025-05-02',
                ],
                'education' => [
                    [
                        'school'      => self::SCHOOL,
                        'degree'      => self::COURSE,
                        'year_start'  => 2021,
                        'year_end'    => 2025,
                        'gpa'         => '1.59',
                        'description' => 'Section A · Alijis Campus',
                    ],
                ],
                'experiences' => [
                    [
                        'role'          => 'OJT Trainee / IT Intern',
                        'company'       => 'Bacolod WebWorks Corp.',
                        'location'      => 'Bacolod City',
                        'type'          => 'Internship',
                        'period_start'  => 'Jan 2025',
                        'period_end'    => 'May 2025',
                        'description'   => 'Built admin CRUD modules in Laravel + Vue.js and wrote database migrations.',
                        'skills'        => ['PHP', 'Laravel', 'Vue.js', 'MySQL', 'Git'],
                        'is_current'    => false,
                        'is_it_related' => true,
                    ],
                ],
                'skills' => [
                    ['name' => 'PHP', 'level' => 83, 'endorsed' => 3],
                    ['name' => 'Laravel', 'level' => 84, 'endorsed' => 3],
                    ['name' => 'Vue.js', 'level' => 80, 'endorsed' => 2],
                    ['name' => 'MySQL', 'level' => 82, 'endorsed' => 3],
                    ['name' => 'Git', 'level' => 81, 'endorsed' => 2],
                    ['name' => 'REST API', 'level' => 78, 'endorsed' => 2],
                ],
                'projects' => [
                    [
                        'title'          => 'Student Co-op Canteen Pre-Order App',
                        'description'    => 'Queue-reducing campus canteen ordering portal with daily sales summaries.',
                        'tech_stack'     => ['Laravel', 'Vue.js', 'MySQL', 'Tailwind CSS'],
                        'category'       => 'Academic Capstone',
                        'role'           => 'Full-Stack Developer',
                        'date_completed' => 'Apr 2025',
                        'outcomes'       => 'Tested with 120 simulated peak lunch orders with zero double-bookings.',
                    ],
                ],
                'achievements' => [],
                'peo_survey' => null,
            ],
        ];
    }
}
