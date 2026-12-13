<?php

namespace App\Mail;

use App\Services\StudentIdHelper;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class SupervisorWelcome extends Mailable
{
    use Queueable, SerializesModels;

    public function __construct(
        public string $supervisorName,
        public string $email,
        public string $assignedProgram,
        public string $temporaryPassword,
        public string $loginUrl = '',
    ) {
        if (empty($this->loginUrl)) {
            $this->loginUrl = StudentIdHelper::resolveLoginAppUrl();
        }
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Welcome to CHMSU HireMe — Your OJT Coordinator Account is Ready',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.supervisor-welcome',
        );
    }
}
