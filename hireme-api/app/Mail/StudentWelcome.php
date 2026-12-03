<?php

namespace App\Mail;

use App\Services\StudentIdHelper;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class StudentWelcome extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $studentName,
        public string $email,
        public string $studentId,
        public string $program,
        public string $campus,
        public string $temporaryPassword = '',
        public string $loginUrl = '',
    ) {
        if (empty($this->temporaryPassword)) {
            $this->temporaryPassword = $this->studentId;
        }

        if (empty($this->loginUrl)) {
            $this->loginUrl = StudentIdHelper::resolveLoginAppUrl();
        }
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Welcome to CHMSU HireMe — Your Student Account is Ready',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.student-welcome',
        );
    }

    /**
     * Queue a welcome email for an imported student unless the address uses a reserved test domain.
     *
     * @param array<int, string> $mailErrors
     */
    public static function queueForRecipient(
        string $email,
        string $studentName,
        string $studentId,
        string $program,
        ?string $campus,
        string $temporaryPassword,
        int &$mailSkipped,
        array &$mailErrors,
    ): void {
        if (StudentIdHelper::isNonDeliverableTestEmail($email)) {
            $mailSkipped++;
            return;
        }

        try {
            Mail::to($email)->queue(new self(
                studentName:       $studentName,
                email:             $email,
                studentId:         $studentId,
                program:           $program,
                campus:            $campus ?? 'Alijis Campus',
                temporaryPassword: $temporaryPassword,
            ));
        } catch (\Throwable $e) {
            $errMsg = $e->getMessage();
            Log::warning("Failed to queue student welcome email to {$email}: {$errMsg}");
            $mailErrors[] = "{$email}: {$errMsg}";
        }
    }
}
