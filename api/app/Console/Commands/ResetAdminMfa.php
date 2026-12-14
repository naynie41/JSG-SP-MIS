<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Domain\Access\Enums\RoleKey;
use App\Domain\Access\Models\User;
use App\Domain\Audit\Services\AuditLogger;
use Illuminate\Console\Command;

/**
 * Clears a System Administrator's MFA (lost or replaced phone) from the server. Every
 * other user's MFA is reset by an administrator in the console; the console cannot help
 * an administrator who cannot pass its MFA challenge.
 *
 * Does exactly what the console's Reset MFA does: clears the secret and recovery codes
 * and signs out every session. The role still requires MFA, so the administrator
 * enrols a new device at their next sign-in. The password is untouched.
 */
class ResetAdminMfa extends Command
{
    protected $signature = 'spmis:reset-admin-mfa {email}';

    protected $description = 'Reset MFA for a System Administrator who lost their device (re-enrolment at next sign-in)';

    public function handle(AuditLogger $audit): int
    {
        $email = (string) $this->argument('email');

        $user = User::with('role')->where('email', $email)->first();
        if ($user === null) {
            $this->error("No user with email {$email}.");

            return self::FAILURE;
        }

        if ($user->role?->key !== RoleKey::SystemAdministrator->value) {
            $this->error("{$email} is not a System Administrator. Reset their MFA from the console's Users page.");

            return self::FAILURE;
        }

        if (! $this->confirm("Reset MFA for {$email}? They will set up a new authenticator at next sign-in.")) {
            $this->line('Nothing changed.');

            return self::FAILURE;
        }

        $user->forceFill([
            'mfa_enabled' => false,
            'mfa_secret' => null,
            'mfa_recovery_codes' => null,
        ])->save();
        $user->tokens()->delete();

        $audit->record('user.mfa_reset', $user);

        $this->info("MFA reset for {$email}. They will enrol a new authenticator at next sign-in.");

        return self::SUCCESS;
    }
}
