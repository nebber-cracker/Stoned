<?php

use Database\Seeders\SeedBsitGraduatesSeeder;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    /**
     * Provision the 20 BSIT Section A graduates (10 for 2022-2023, 10 for 2024-2025)
     * idempotently during deployment migrations.
     */
    public function up(): void
    {
        (new SeedBsitGraduatesSeeder())->run();
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Preserved across rollbacks; re-running up() is idempotent.
    }
};
