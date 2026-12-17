<?php

declare(strict_types=1);

namespace App\Domain\Access\Models;

use App\Domain\Access\Concerns\MdaScoped;
use App\Domain\Access\Concerns\ScopedToMda;
use App\Domain\Access\Enums\UserStatus;
use App\Domain\Audit\Concerns\Auditable;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Laravel\Sanctum\HasApiTokens;

/**
 * @property string $id
 * @property string $name
 * @property string $email
 * @property Carbon|null $email_verified_at
 * @property string $password
 * @property bool $must_change_password
 * @property Carbon|null $default_password_expires_at
 * @property string|null $mda_id
 * @property string|null $role_id
 * @property UserStatus $status
 * @property string|null $mfa_secret
 * @property list<string>|null $mfa_recovery_codes
 * @property bool $mfa_enabled
 * @property int $failed_login_attempts
 * @property Carbon|null $locked_until
 * @property Carbon|null $last_login_at
 * @property-read Mda|null $mda
 * @property-read Role|null $role
 */
class User extends Authenticatable implements MdaScoped
{
    /** @use HasFactory<UserFactory> */
    use Auditable, HasApiTokens, HasFactory, HasUuids, Notifiable, ScopedToMda, SoftDeletes;

    /**
     * Users are MDA-scoped on their `mda_id` column (not the Phase 2 default).
     */
    public function mdaOwnershipColumn(): string
    {
        return 'mda_id';
    }

    /**
     * Operational/auth-state columns excluded from audit (changes to only these
     * produce no audit entry). The semantic auth events (login, lockout, MFA)
     * are audited explicitly instead.
     *
     * @return list<string>
     */
    protected function auditExcluded(): array
    {
        return [
            'last_login_at',
            'failed_login_attempts',
            'locked_until',
            'remember_token',
            'mfa_secret',
            'mfa_recovery_codes',
            'mfa_enabled',
        ];
    }

    /**
     * A user's full name is PII and is masked in audit snapshots (SECURITY.md).
     *
     * @return list<string>
     */
    protected function auditMask(): array
    {
        return ['name'];
    }

    /**
     * Mass-assignable attributes. The MFA secret and lockout counters are
     * intentionally excluded — they are managed by application logic, never
     * by mass assignment (SECURITY.md).
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'email',
        'password',
        'mda_id',
        'role_id',
        'status',
        'mfa_enabled',
    ];

    /**
     * Model-level defaults mirroring the database defaults so freshly
     * instantiated models match what is persisted.
     *
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => UserStatus::Active->value,
        'mfa_enabled' => false,
        'failed_login_attempts' => 0,
    ];

    /**
     * Attributes hidden from serialization. The MFA secret is never exposed.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'mfa_secret',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            // Deliberately NOT in $fillable: set only via forceFill, so no request
            // payload can clear a pending forced password change (SECURITY.md §2).
            'must_change_password' => 'boolean',
            'default_password_expires_at' => 'datetime',
            'status' => UserStatus::class,
            'mfa_secret' => 'encrypted', // encrypted at rest (SECURITY.md §2)
            'mfa_recovery_codes' => 'encrypted:array', // one-time codes, encrypted at rest
            'mfa_enabled' => 'boolean',
            'failed_login_attempts' => 'integer',
            'locked_until' => 'datetime',
            'last_login_at' => 'datetime',
        ];
    }

    /**
     * Whether MFA is mandatory for this user (driven by the role, FR-UAM-04).
     *
     * A local/dev testing escape hatch (config `security.mfa.enforce`, env
     * `MFA_ENFORCE`) can disable this — but ONLY outside production. In production
     * the control is always on regardless of the flag, so it can never be weakened
     * (SECURITY.md §2/§12).
     */
    public function mfaRequired(): bool
    {
        if (! config('security.mfa.enforce', true) && ! app()->environment('production')) {
            return false;
        }

        return (bool) $this->role?->requires_mfa;
    }

    /**
     * Whether the account is currently locked out (FR-UAM-06).
     */
    public function isLocked(): bool
    {
        return $this->locked_until !== null && $this->locked_until->isFuture();
    }

    /** Still on the default password, and past the time it was good for. */
    public function defaultPasswordExpired(): bool
    {
        return $this->must_change_password && $this->default_password_expires_at?->isPast() === true;
    }

    /**
     * Record a failed login/MFA attempt and apply lockout with exponential
     * backoff once the configured threshold is reached. Returns true if this
     * attempt caused (or extended) a lock.
     */
    public function registerFailedAttempt(): bool
    {
        $this->increment('failed_login_attempts');

        $max = (int) config('security.lockout.max_attempts');

        if ($this->failed_login_attempts < $max) {
            return false;
        }

        $decay = (int) config('security.lockout.decay_minutes');
        $multiplier = max(1, (int) config('security.lockout.multiplier'));
        $cap = (int) config('security.lockout.max_minutes');

        $exponent = $this->failed_login_attempts - $max; // 0 on the first lock
        $minutes = min($decay * ($multiplier ** $exponent), $cap);

        $this->forceFill(['locked_until' => now()->addMinutes($minutes)])->save();

        return true;
    }

    /**
     * Clear lockout state after a successful authentication.
     */
    public function clearLockout(): void
    {
        if ($this->failed_login_attempts === 0 && $this->locked_until === null) {
            return;
        }

        $this->forceFill([
            'failed_login_attempts' => 0,
            'locked_until' => null,
        ])->save();
    }

    /**
     * Consume a one-time recovery code if it matches. Returns true and removes
     * the code on success; false otherwise (constant-time comparison).
     */
    public function consumeRecoveryCode(string $code): bool
    {
        $code = trim($code);
        $codes = $this->mfa_recovery_codes ?? [];

        foreach ($codes as $index => $stored) {
            if (hash_equals((string) $stored, $code)) {
                unset($codes[$index]);
                $this->forceFill(['mfa_recovery_codes' => array_values($codes)])->save();

                return true;
            }
        }

        return false;
    }

    /**
     * The MDA this user belongs to (nullable for non-MDA-bound roles).
     *
     * @return BelongsTo<Mda, $this>
     */
    public function mda(): BelongsTo
    {
        return $this->belongsTo(Mda::class);
    }

    /**
     * The user's role (single role per user, PRD FR-UAM-02). Permissions are
     * resolved through the role; authorization always checks permissions.
     *
     * @return BelongsTo<Role, $this>
     */
    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    /**
     * Cached list of permission keys for this instance (the Gate resolves every
     * ability check through here, so avoid reloading the role each time).
     *
     * @var list<string>|null
     */
    private ?array $permissionKeysCache = null;

    /**
     * The permission keys granted to this user via their role.
     *
     * @return list<string>
     */
    public function permissionKeys(): array
    {
        return $this->permissionKeysCache ??= ($this->role?->permissions->pluck('key')->all() ?? []);
    }

    /**
     * Whether the user has a given `module.action` permission.
     */
    public function hasPermission(string $key): bool
    {
        return in_array($key, $this->permissionKeys(), true);
    }

    /**
     * Whether the user may see data across all MDAs (FR-UAM-03 bypass). Granted
     * by the `cross-mda.view` permission to oversight roles.
     */
    public function canAccessAllMdas(): bool
    {
        return $this->hasPermission('cross-mda.view');
    }

    /**
     * Cached list of MDA ids this user may access: their own MDA plus any MDA
     * with an active (non-expired) cross-MDA grant.
     *
     * @var list<string>|null
     */
    private ?array $accessibleMdaIdsCache = null;

    /**
     * @return list<string>
     */
    public function accessibleMdaIds(): array
    {
        if ($this->accessibleMdaIdsCache !== null) {
            return $this->accessibleMdaIdsCache;
        }

        $ids = $this->mda_id !== null ? [$this->mda_id] : [];

        // Only grants that currently open access. This filters REVOKED as well as
        // expired: revoking retains the row for the audit trail (NFR-PRV-01), so the row
        // existing no longer means access is held.
        $granted = $this->mdaAccessGrants()
            ->active()
            ->pluck('mda_id')
            ->all();

        return $this->accessibleMdaIdsCache = array_values(array_unique([...$ids, ...$granted]));
    }

    /**
     * Explicit grants giving this user access to MDAs other than their own.
     *
     * @return HasMany<MdaAccessGrant, $this>
     */
    public function mdaAccessGrants(): HasMany
    {
        return $this->hasMany(MdaAccessGrant::class);
    }

    protected static function newFactory(): UserFactory
    {
        return UserFactory::new();
    }

    /**
     * Invalidate all access tokens whenever the password changes
     * (SECURITY.md §2: invalidate tokens on password change).
     */
    protected static function booted(): void
    {
        static::updated(function (User $user): void {
            if ($user->wasChanged('password')) {
                $user->tokens()->delete();
            }
        });
    }
}
