<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Domain\Access\Enums\RoleKey;
use App\Domain\Access\Models\User;
use App\Domain\Access\Support\PasswordRules;
use App\Domain\Audit\Services\AuditLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

/**
 * Lets a System Administrator who has forgotten their password set a new one from the
 * server. Every other user is reset by an administrator in the console; the console
 * cannot help an administrator who cannot sign in to it.
 *
 * Like spmis:create-admin, the password is prompted (never an argument) and checked
 * against the app's password policy. It also clears any lockout and signs out every
 * session. MFA is untouched: a forgotten password is not a lost device.
 */
class ResetAdminPassword extends Command
{
    protected $signature = 'spmis:reset-admin-password {email}';

    protected $description = 'Set a new password for a System Administrator (password prompted, not passed as an argument)';

    public function handle(AuditLogger $audit): int
    {
        $email = (string) $this->argument('email');

        $user = User::with('role')->where('email', $email)->first();
        if ($user === null) {
            $this->error("No user with email {$email}.");

            return self::FAILURE;
        }

        if ($user->role?->key !== RoleKey::SystemAdministrator->value) {
            $this->error("{$email} is not a System Administrator. Reset their password from the console's Users page.");

            return self::FAILURE;
        }

        $password = (string) $this->secret('New password (min 12 chars, not a breached password)');
        $confirm = (string) $this->secret('Confirm new password');

        $validator = Validator::make(
            ['password' => $password, 'password_confirmation' => $confirm],
            ['password' => PasswordRules::default()],
        );
        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $message) {
                $this->error($message);
            }

            return self::FAILURE;
        }

        // The operator chose this password themselves, so no forced change follows.
        $user->password = $password; // hashed by the model cast
        $user->forceFill(['must_change_password' => false])->save();
        $user->clearLockout();
        $user->tokens()->delete();

        $audit->record('user.password_reset_cli', $user);

        $this->info("Password updated for {$email}. All of their sessions were signed out.");

        return self::SUCCESS;
    }
}
