<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Access;

use App\Domain\Access\Enums\UserStatus;
use App\Domain\Access\Models\User;
use App\Domain\Access\Services\TemporaryPasswordIssuer;
use App\Domain\Audit\Services\AuditLogger;
use App\Http\Controllers\Controller;
use App\Http\Requests\Access\StoreUserRequest;
use App\Http\Requests\Access\UpdateUserRequest;
use App\Http\Resources\UserResource;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

/**
 * Admin management of users (PRD FR-UAM-02, FR-UAM-03). Results are MDA-scoped by
 * the User model's global scope; each route declares its permission; every
 * mutation is audited (create/update/status via the Auditable model, and the
 * token/MFA actions explicitly, since they touch non-audited columns).
 */
class UserController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function index(): JsonResponse
    {
        $users = User::query()->with('role.permissions', 'mda')->orderBy('name')->get();

        return ApiResponse::success(['users' => UserResource::collection($users)->resolve()]);
    }

    /** A new account starts on the default password, which its holder must change. */
    public function store(StoreUserRequest $request, TemporaryPasswordIssuer $issuer): JsonResponse
    {
        $user = new User($request->validated());
        $temporaryPassword = $issuer->issueFor($user);

        return ApiResponse::success(
            [
                ...(new UserResource($user->load('role.permissions', 'mda')))->resolve(),
                'temporary_password' => $temporaryPassword,
                'temporary_password_expires_at' => $user->default_password_expires_at?->toIso8601String(),
            ],
            status: 201,
        );
    }

    public function show(User $user): JsonResponse
    {
        return ApiResponse::success((new UserResource($user->load('role.permissions', 'mda')))->resolve());
    }

    public function update(UpdateUserRequest $request, User $user): JsonResponse
    {
        $user->update($request->validated());

        return ApiResponse::success((new UserResource($user->fresh()->load('role.permissions', 'mda')))->resolve());
    }

    public function suspend(User $user): JsonResponse
    {
        return $this->changeStatus($user, UserStatus::Suspended);
    }

    public function deactivate(User $user): JsonResponse
    {
        return $this->changeStatus($user, UserStatus::Deactivated);
    }

    public function activate(User $user): JsonResponse
    {
        return $this->changeStatus($user, UserStatus::Active);
    }

    /**
     * Reset a user to the default password (FR-UAM-06, SECURITY.md §2).
     *
     * This previously only revoked tokens — the user signed back in with the SAME
     * password, which meant a forgotten password could not be recovered by anyone.
     *
     * It is returned for the administrator to pass on (there is no mail dependency in
     * the auth flow by design) and is never audited or logged.
     */
    public function forcePasswordReset(User $user, TemporaryPasswordIssuer $issuer): JsonResponse
    {
        $temporaryPassword = $issuer->issueFor($user);

        $this->audit->record('user.password_reset_forced', $user);

        return ApiResponse::success([
            'message' => 'Password reset to the default. The user must change it at next sign-in.',
            'temporary_password' => $temporaryPassword,
            'temporary_password_expires_at' => $user->default_password_expires_at?->toIso8601String(),
        ]);
    }

    /**
     * Reset the user's MFA (e.g. lost device). Clears their secret/recovery codes
     * and revokes tokens; if their role requires MFA they must re-enrol at next
     * login (FR-UAM-04).
     */
    public function resetMfa(User $user): JsonResponse
    {
        $user->forceFill([
            'mfa_enabled' => false,
            'mfa_secret' => null,
            'mfa_recovery_codes' => null,
        ])->save();
        $user->tokens()->delete();

        $this->audit->record('user.mfa_reset', $user);

        return ApiResponse::success(['message' => 'MFA has been reset for the user.']);
    }

    /**
     * Lift a lockout from repeated failed sign-ins (FR-UAM-06).
     *
     * A lockout is a rate limit, not a sanction: it exists to make password guessing
     * expensive, and it expires on its own. But the backoff is exponential and capped
     * in hours, so a user who fat-fingers their password five times can be shut out for
     * the rest of the working day with nobody able to help them — the admin console
     * showed "locked" and offered nothing to do about it.
     *
     * This clears the counter and the timer, and nothing else. It is deliberately NOT
     * folded into `activate`: status and lockout are independent, and clearing a lock as
     * a side effect of a status change would mean an admin reactivating a suspended
     * account silently undid a live brute-force defence.
     *
     * Tokens are left alone. The user has no valid session — they could not sign in —
     * and revoking tokens they do not have would only sign out any parallel session
     * they legitimately still hold.
     */
    public function unlock(User $user): JsonResponse
    {
        $wasLocked = $user->isLocked();

        $user->clearLockout();

        $this->audit->record('user.unlocked', $user, before: ['was_locked' => $wasLocked]);

        return ApiResponse::success([
            'message' => $wasLocked
                ? 'The account is unlocked. The user can sign in again now.'
                : 'The account was not locked. Any failed sign-in attempts have been cleared.',
            'user' => (new UserResource($user->fresh()->load('role.permissions', 'mda')))->resolve(),
        ]);
    }

    private function changeStatus(User $user, UserStatus $status): JsonResponse
    {
        $user->update(['status' => $status]);

        // Suspended/deactivated users must not keep an active session.
        if ($status !== UserStatus::Active) {
            $user->tokens()->delete();
        }

        return ApiResponse::success((new UserResource($user->fresh()->load('role.permissions', 'mda')))->resolve());
    }
}
