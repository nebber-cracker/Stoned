<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OjtHourSetting extends Model
{
    protected $table = 'ojt_hour_settings';

    protected $fillable = [
        'scope',
        'scope_key',
        'course',
        'campus',
        'company_required_hours',
        'supervisor_required_hours',
        'total_required_hours',
        'updated_by_user_id',
        'change_reason',
    ];

    protected function casts(): array
    {
        return [
            'company_required_hours'    => 'integer',
            'supervisor_required_hours' => 'integer',
            'total_required_hours'      => 'integer',
        ];
    }

    public function updatedBy()
    {
        return $this->belongsTo(User::class, 'updated_by_user_id');
    }
}
