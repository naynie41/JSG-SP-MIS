<?php

declare(strict_types=1);

namespace App\Domain\Access\Services;

use App\Domain\Access\Models\User;

/**
 * Puts an account on the shared default password, for a new user and for an
 * administrator's reset alike (SECURITY.md §2, FR-UAM-06).
 *
 * One known password for everyone is the owner's choice, so it protects nothing by
 * itself: `must_change_password` is what limits it to the first sign-in, and it stops
 * working after `security.default_password_days`. It can never
 * become someone's own password, because PasswordRules asks for more characters than
 * MAX_LENGTH allows. It is set directly on the model for the same reason.
 */
final class TemporaryPasswordIssuer
{
    public const MAX_LENGTH = 8;

    /**
     * Saves the user on the default password and requires them to change it. Returns the
     * password for the administrator to pass on; it is never audited or logged.
     */
    public function issueFor(User $user): string
    {
        $password = $this->defaultPassword();

        // forceFill: `must_change_password` is deliberately absent from $fillable so
        // no request payload can ever clear it by mass assignment.
        $user->forceFill([
            'password' => $password,
            'must_change_password' => true,
            'default_password_expires_at' => now()->addDays(max(1, (int) config('security.default_password_days'))),
        ])->save();

        // Any live session must not survive a reset.
        $user->tokens()->delete();

        return $password;
    }

    private function defaultPassword(): string
    {
        $password = (string) config('security.default_password');

        abort_if(
            $password === '' || mb_strlen($password) > self::MAX_LENGTH,
            503,
            'The default password is not set up on the server. Set DEFAULT_USER_PASSWORD to 1 to '.self::MAX_LENGTH.' characters.',
        );

        return $password;
    }
}
