<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OjtPosting extends Model
{
    protected $fillable = [
        'company_user_id',
        'title',
        'company_name',
        'company_initial',
        'company_color',
        'department',
        'industry',
        'location',
        'contact_name',
        'contact_phone',
        'branch_name',
        'latitude',
        'longitude',
        'description',
        'learning_outcomes',
        'required_skills',
        'required_documents',
        'qualifications',
        'preferred_courses',
        'slots_total',
        'slots_remaining',
        'duration',
        'schedule_type',
        'status',
        'expires_at',
    ];

    protected $casts = [
        'required_skills'    => 'array',
        'required_documents' => 'array',
        'qualifications'     => 'array',
        'preferred_courses'  => 'array',
        'expires_at'         => 'datetime',
        'latitude'           => 'float',
        'longitude'          => 'float',
    ];

    public function company()
    {
        return $this->belongsTo(User::class, 'company_user_id');
    }

    public function interests()
    {
        return $this->hasMany(StudentOjtInterest::class, 'ojt_posting_id');
    }

    /**
     * Statuses that reserve or occupy a training slot on an OJT posting.
     * Including endorsement_requested and endorsed prevents double-booking a slot
     * once a student has accepted an invite or a company requested endorsement.
     */
    public const OCCUPYING_STATUSES = [
        'endorsement_requested',
        'endorsed',
        'interview_scheduled',
        'company_accepted',
        'accepted',
        'ojt_confirmed',
        'ojt_started',
    ];

    /**
     * Count how many slots are occupied or reserved in this posting.
     */
    public function getOccupiedSlotsCount(): int
    {
        return $this->interests()
            ->whereIn('status', self::OCCUPYING_STATUSES)
            ->count();
    }

    /**
     * Calculate remaining slots dynamically.
     */
    public function calculateSlotsRemaining(): int
    {
        $occupied = $this->getOccupiedSlotsCount();
        return max(0, (int) ($this->slots_total ?? 1) - $occupied);
    }

    /**
     * Recalculate and synchronize the slots_remaining database column.
     */
    public function syncSlotsRemaining(bool $save = true): int
    {
        $remaining = $this->calculateSlotsRemaining();
        if ($this->slots_remaining !== $remaining) {
            $this->slots_remaining = $remaining;
            if ($save) {
                $this->saveQuietly();
            }
        }
        return $remaining;
    }
}
