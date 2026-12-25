<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class JobApplication extends Model
{
    protected $fillable = [
        'job_listing_id',
        'applicant_user_id',
        'status',
        'initiated_by',
        'invited_by_user_id',
        'invited_at',
        'invite_message',
        'invite_responded_at',
        'match_score',
        'cover_letter',
        'custom_resume_url',
        'earliest_start_date',
        'expected_salary',
        'withdrawal_reason',
        'onboarding_checklist',
        'notes',
        'offer_details',
        'offer_decision',
        'offer_decided_at',
    ];

    protected $casts = [
        'offer_details'        => 'array',
        'offer_decided_at'     => 'datetime',
        'invited_at'           => 'datetime',
        'invite_responded_at'  => 'datetime',
        'onboarding_checklist' => 'array',
        'earliest_start_date'  => 'date',
    ];

    public function jobListing()
    {
        return $this->belongsTo(JobListing::class);
    }

    public function applicant()
    {
        return $this->belongsTo(User::class, 'applicant_user_id');
    }

    public function interviews()
    {
        return $this->hasMany(Interview::class);
    }

    public function invitedBy()
    {
        return $this->belongsTo(User::class, 'invited_by_user_id');
    }
}
