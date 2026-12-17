<?php

declare(strict_types=1);

namespace Tests\Feature\Access;

use App\Domain\Access\Enums\RoleKey;
use App\Domain\Access\Models\Mda;
use App\Domain\Access\Models\Role;
use App\Domain\Access\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/**
 * Administrator-initiated password reset and the forced change that follows
 * (FR-UAM-06, SECURITY.md §2).
 *
 * Before this existed, `force-password-reset` only revoked tokens: the user signed
 * back in with the SAME password and no route let an administrator set one, so a
 * forgotten password meant a permanently unusable account.
 */
class ForcedPasswordChangeTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $officer;

    private Mda $mda;

    protected function setUp(): void
    {
        parent::setUp();

        config(['security.default_password' => 'Start123']);
        $this->seed(RolesAndPermissionsSeeder::class);
        // No breached-password network calls in tests.
        Http::fake(['*' => Http::response('', 200)]);

        $this->mda = Mda::factory()->create(['name' => 'MDA A']);
        $roleId = fn (RoleKey $k) => Role::where('key', $k->value)->firstOrFail()->id;

        $this->admin = User::factory()->create(['role_id' => $roleId(RoleKey::SystemAdministrator)]);
        $this->officer = User::factory()->create([
            'mda_id' => $this->mda->id,
            'role_id' => $roleId(RoleKey::MdaAdmin),
        ]);
    }

    private function token(User $user): string
    {
        return $user->createToken('test')->plainTextToken;
    }

    // ---------------------------------------------------------------- the reset

    public function test_force_reset_puts_the_account_on_the_default_password(): void
    {
        $response = $this->withToken($this->token($this->admin))
            ->postJson("/api/v1/users/{$this->officer->id}/force-password-reset")
            ->assertOk();

        $temporary = $response->json('data.temporary_password');

        $this->assertSame('Start123', $temporary);

        // It must actually be the account's password now — the old bug was that
        // nothing changed, so the user kept signing in with the forgotten one.
        $this->assertTrue(Hash::check($temporary, $this->officer->fresh()->password));
    }

    public function test_force_reset_sets_the_flag_and_revokes_sessions(): void
    {
        $liveToken = $this->officer->createToken('live')->plainTextToken;

        $this->withToken($this->token($this->admin))
            ->postJson("/api/v1/users/{$this->officer->id}/force-password-reset")
            ->assertOk();

        $this->assertTrue((bool) $this->officer->fresh()->must_change_password);

        $this->app['auth']->forgetGuards();
        $this->withToken($liveToken)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_temporary_password_is_never_written_to_the_audit_log(): void
    {
        $response = $this->withToken($this->token($this->admin))
            ->postJson("/api/v1/users/{$this->officer->id}/force-password-reset")
            ->assertOk();

        $temporary = (string) $response->json('data.temporary_password');

        $this->assertDatabaseHas('audit_log', [
            'action' => 'user.password_reset_forced',
            'entity_id' => $this->officer->id,
        ]);

        // Scan the whole row, not one column: a temporary password must not reach
        // `before`, `after`, or anywhere else in the trail.
        foreach (DB::table('audit_log')->get() as $row) {
            $this->assertStringNotContainsString(
                $temporary,
                (string) json_encode($row),
                'The temporary password leaked into the audit log.',
            );
        }
    }

    // ------------------------------------------------------------- the blocking

    public function test_flagged_user_is_blocked_from_ordinary_endpoints(): void
    {
        $this->officer->forceFill(['must_change_password' => true])->save();

        $this->withToken($this->token($this->officer))
            ->getJson('/api/v1/users')
            ->assertStatus(403)
            ->assertJsonPath('error.code', 'PASSWORD_CHANGE_REQUIRED');
    }

    public function test_flagged_user_may_still_reach_me_logout_and_password(): void
    {
        $this->officer->forceFill(['must_change_password' => true])->save();
        $token = $this->token($this->officer);

        $this->withToken($token)->getJson('/api/v1/auth/me')->assertOk();

        // The change endpoint itself must never be blocked, or the user is stuck.
        $this->withToken($token)->postJson('/api/v1/auth/password', [
            'current_password' => 'password',
            'password' => 'An0ther!Str0ngPass',
            'password_confirmation' => 'An0ther!Str0ngPass',
        ])->assertOk();
    }

    public function test_unauthenticated_requests_are_unaffected(): void
    {
        // The middleware is global; it must not turn anonymous failures into 403s.
        // 401 (bad credentials) is the correct answer here — the point is that it is
        // NOT PASSWORD_CHANGE_REQUIRED.
        $this->postJson('/api/v1/auth/login', [
            'email' => 'nobody@example.test',
            'password' => 'wrong-password',
        ])->assertStatus(401);

        // And a token-less call to a protected route stays 401, not 403.
        $this->getJson('/api/v1/users')->assertUnauthorized();
    }

    // ------------------------------------------------------------- the clearing

    public function test_changing_the_password_clears_the_flag_and_restores_access(): void
    {
        $this->officer->forceFill(['must_change_password' => true])->save();

        $this->withToken($this->token($this->officer))->postJson('/api/v1/auth/password', [
            'current_password' => 'password',
            'password' => 'Ch0sen!ByTheUser1',
            'password_confirmation' => 'Ch0sen!ByTheUser1',
        ])->assertOk();

        $this->assertFalse((bool) $this->officer->fresh()->must_change_password);

        // Changing the password revokes tokens, so sign in again and confirm the
        // user is no longer blocked.
        $this->app['auth']->forgetGuards();
        $fresh = $this->token($this->officer->fresh());
        $this->withToken($fresh)->getJson('/api/v1/auth/me')->assertOk();
    }

    /**
     * Pins the request CONTRACT the SPA must satisfy.
     *
     * PasswordRules carries Laravel's `confirmed` rule, so omitting
     * `password_confirmation` fails the whole request — which is exactly the bug that
     * reached production: the client sent only `current_password` and `password`, and
     * every change died with a generic "The request is invalid."
     */
    public function test_password_change_requires_the_confirmation_field(): void
    {
        $this->officer->forceFill(['must_change_password' => true])->save();

        $this->withToken($this->token($this->officer))->postJson('/api/v1/auth/password', [
            'current_password' => 'password',
            'password' => 'An0ther!Str0ngPass',
            // password_confirmation deliberately omitted
        ])->assertStatus(422);

        // The reset must still stand: a rejected change cannot clear the flag.
        $this->assertTrue((bool) $this->officer->fresh()->must_change_password);
    }

    public function test_flag_cannot_be_cleared_by_mass_assignment(): void
    {
        $this->officer->forceFill(['must_change_password' => true])->save();

        // Not fillable, so a crafted payload must not clear it even on a route the
        // user is otherwise allowed to call.
        $this->withToken($this->token($this->admin))
            ->putJson("/api/v1/users/{$this->officer->id}", [
                'name' => 'Renamed',
                'must_change_password' => false,
            ])->assertOk();

        $this->assertTrue((bool) $this->officer->fresh()->must_change_password);
    }

    // ------------------------------------------------------------ account setup

    public function test_admin_created_accounts_start_flagged(): void
    {
        $roleId = Role::where('key', RoleKey::MdaAdmin->value)->firstOrFail()->id;

        $response = $this->withToken($this->token($this->admin))
            ->postJson('/api/v1/users', [
                'name' => 'New Officer',
                'email' => 'new.officer@example.test',
                // A password sent by an older client is ignored.
                'password' => 'Sup3rStr0ng!Pass',
                'mda_id' => $this->mda->id,
                'role_id' => $roleId,
            ])->assertCreated();

        $created = User::where('email', 'new.officer@example.test')->firstOrFail();

        $this->assertTrue((bool) $created->must_change_password);
        $this->assertTrue($response->json('data.must_change_password'));
        $this->assertSame('Start123', $response->json('data.temporary_password'));

        // It signs them in, and they can do nothing but change it.
        $this->app['auth']->forgetGuards();
        $token = $this->postJson('/api/v1/auth/login', ['email' => $created->email, 'password' => 'Start123'])
            ->assertOk()->json('data.token');
        $this->withToken($token)->getJson('/api/v1/users')
            ->assertForbidden()->assertJsonPath('error.code', 'PASSWORD_CHANGE_REQUIRED');
    }

    public function test_an_unused_default_password_stops_working_until_the_next_reset(): void
    {
        config(['security.default_password_days' => 3]);
        $reset = fn () => $this->withToken($this->token($this->admin))
            ->postJson("/api/v1/users/{$this->officer->id}/force-password-reset")->assertOk();
        $login = function (string $password) {
            $this->app['auth']->forgetGuards();

            return $this->withoutToken()->postJson('/api/v1/auth/login', ['email' => $this->officer->email, 'password' => $password]);
        };

        $this->assertNotNull($reset()->json('data.temporary_password_expires_at'));

        $this->travel(71)->hours();
        $login('Start123')->assertOk();

        $this->travel(2)->hours();
        $login('Start123')->assertForbidden()->assertJsonPath('error.code', 'DEFAULT_PASSWORD_EXPIRED');
        // A wrong guess learns nothing about the account.
        $login('wrong-password')->assertUnauthorized()->assertJsonPath('error.code', 'INVALID_CREDENTIALS');

        $this->app['auth']->forgetGuards();
        $reset();
        $login('Start123')->assertOk();
    }

    public function test_a_password_the_user_chose_never_expires(): void
    {
        $this->officer->forceFill([
            'must_change_password' => true,
            'default_password_expires_at' => now()->addDay(),
        ])->save();
        $this->withToken($this->token($this->officer))->postJson('/api/v1/auth/password', [
            'current_password' => 'password',
            'password' => 'Ch0sen!ByTheUser1',
            'password_confirmation' => 'Ch0sen!ByTheUser1',
        ])->assertOk();

        $this->travel(30)->days();
        $this->app['auth']->forgetGuards();
        $this->withoutToken()->postJson('/api/v1/auth/login', [
            'email' => $this->officer->email, 'password' => 'Ch0sen!ByTheUser1',
        ])->assertOk();
    }

    public function test_the_default_password_cannot_be_kept_as_ones_own(): void
    {
        $this->officer->forceFill(['password' => 'Start123', 'must_change_password' => true])->save();

        $this->withToken($this->token($this->officer))->postJson('/api/v1/auth/password', [
            'current_password' => 'Start123',
            'password' => 'Start123',
            'password_confirmation' => 'Start123',
        ])->assertStatus(422);

        $this->assertTrue((bool) $this->officer->fresh()->must_change_password);
    }

    public function test_a_missing_or_long_default_stops_the_reset_and_leaves_the_account_alone(): void
    {
        $before = $this->officer->password;

        foreach ([null, '', 'NineChars'] as $bad) {
            config(['security.default_password' => $bad]);
            $this->withToken($this->token($this->admin))
                ->postJson("/api/v1/users/{$this->officer->id}/force-password-reset")
                ->assertStatus(503);
        }

        $this->assertSame($before, $this->officer->fresh()->password);
        $this->assertFalse((bool) $this->officer->fresh()->must_change_password);
    }

    public function test_create_admin_command_does_not_flag_the_operator(): void
    {
        // The operator running the CLI chooses their own password at the prompt, so
        // there is no shared secret to retire and no change to force.
        $this->artisan('spmis:create-admin', ['email' => 'cli.admin@example.test'])
            ->expectsQuestion('Password (min 12 chars, not a breached password)', 'Sup3rStr0ng!Pass')
            ->expectsQuestion('Confirm password', 'Sup3rStr0ng!Pass')
            ->assertExitCode(0);

        $created = User::where('email', 'cli.admin@example.test')->firstOrFail();

        $this->assertFalse((bool) $created->must_change_password);
    }

    // ------------------------------------------------- admin reset from the CLI

    public function test_reset_admin_password_command_lets_a_locked_out_admin_back_in(): void
    {
        $this->admin->forceFill([
            'must_change_password' => true,
            'failed_login_attempts' => 5,
            'locked_until' => now()->addHour(),
        ])->save();
        $liveToken = $this->token($this->admin);

        $this->artisan('spmis:reset-admin-password', ['email' => $this->admin->email])
            ->expectsQuestion('New password (min 12 chars, not a breached password)', 'N3w!AdminPassw0rd')
            ->expectsQuestion('Confirm new password', 'N3w!AdminPassw0rd')
            ->assertExitCode(0);

        $admin = $this->admin->fresh();
        $this->assertTrue(Hash::check('N3w!AdminPassw0rd', $admin->password));
        $this->assertFalse((bool) $admin->must_change_password);
        $this->assertFalse($admin->isLocked());
        $this->assertDatabaseHas('audit_log', ['action' => 'user.password_reset_cli', 'entity_id' => $admin->id]);

        $this->app['auth']->forgetGuards();
        $this->withToken($liveToken)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_reset_admin_password_command_refuses_non_admins_and_bad_passwords(): void
    {
        $original = $this->officer->password;

        // Everyone else is reset by an administrator in the console.
        $this->artisan('spmis:reset-admin-password', ['email' => $this->officer->email])
            ->assertExitCode(1);
        $this->assertSame($original, $this->officer->fresh()->password);

        $adminPassword = $this->admin->password;
        $this->artisan('spmis:reset-admin-password', ['email' => $this->admin->email])
            ->expectsQuestion('New password (min 12 chars, not a breached password)', 'N3w!AdminPassw0rd')
            ->expectsQuestion('Confirm new password', 'Different!Passw0rd')
            ->assertExitCode(1);
        $this->assertSame($adminPassword, $this->admin->fresh()->password);
    }

    public function test_reset_admin_mfa_command_clears_mfa_for_re_enrolment(): void
    {
        $this->admin->forceFill([
            'mfa_enabled' => true,
            'mfa_secret' => 'JBSWY3DPEHPK3PXP',
            'mfa_recovery_codes' => ['code-1', 'code-2'],
        ])->save();
        $password = $this->admin->password;
        $liveToken = $this->token($this->admin);

        $this->artisan('spmis:reset-admin-mfa', ['email' => $this->admin->email])
            ->expectsConfirmation("Reset MFA for {$this->admin->email}? They will set up a new authenticator at next sign-in.", 'yes')
            ->assertExitCode(0);

        $admin = $this->admin->fresh();
        $this->assertFalse((bool) $admin->mfa_enabled);
        $this->assertNull($admin->mfa_secret);
        $this->assertNull($admin->mfa_recovery_codes);
        $this->assertSame($password, $admin->password);
        $this->assertDatabaseHas('audit_log', ['action' => 'user.mfa_reset', 'entity_id' => $admin->id]);

        $this->app['auth']->forgetGuards();
        $this->withToken($liveToken)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_reset_admin_mfa_command_refuses_non_admins_and_a_declined_prompt(): void
    {
        $this->artisan('spmis:reset-admin-mfa', ['email' => $this->officer->email])
            ->assertExitCode(1);

        $this->admin->forceFill(['mfa_enabled' => true, 'mfa_secret' => 'JBSWY3DPEHPK3PXP'])->save();

        $this->artisan('spmis:reset-admin-mfa', ['email' => $this->admin->email])
            ->expectsConfirmation("Reset MFA for {$this->admin->email}? They will set up a new authenticator at next sign-in.", 'no')
            ->assertExitCode(1);

        $this->assertTrue((bool) $this->admin->fresh()->mfa_enabled);
    }
}
