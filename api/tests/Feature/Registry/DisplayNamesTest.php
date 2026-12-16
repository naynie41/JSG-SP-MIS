<?php

declare(strict_types=1);

namespace Tests\Feature\Registry;

use App\Domain\Access\Enums\RoleKey;
use App\Domain\Access\Models\Mda;
use App\Domain\Access\Models\Role;
use App\Domain\Access\Models\User;
use App\Domain\Benefit\Models\Benefit;
use App\Domain\Benefit\Models\BenefitFlag;
use App\Domain\Grievance\Models\Grievance;
use App\Domain\Programme\Models\Programme;
use App\Domain\Referral\Models\Referral;
use App\Domain\Registry\Enums\HouseholdRole;
use App\Domain\Registry\Models\Beneficiary;
use App\Domain\Registry\Models\Household;
use App\Domain\Registry\Models\HouseholdMembership;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Lists name the people, agencies and programmes on a record instead of returning only ids.
 * Names are all they add: no identifier or contact detail crosses an agency this way.
 */
class DisplayNamesTest extends TestCase
{
    use RefreshDatabase;

    private Mda $health;

    private Mda $education;

    private User $healthUser;

    private User $educationUser;

    private Beneficiary $person;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);

        $this->health = Mda::factory()->create(['name' => 'Ministry of Health']);
        $this->education = Mda::factory()->create(['name' => 'Ministry of Education']);
        $this->healthUser = $this->user($this->health);
        $this->educationUser = $this->user($this->education);
        $this->person = $this->person($this->health, 'Hauwa', 'Garba');
    }

    private function user(Mda $mda): User
    {
        return User::factory()->create([
            'mda_id' => $mda->id,
            'role_id' => Role::where('key', RoleKey::MdaAdmin->value)->firstOrFail()->id,
        ]);
    }

    private function person(Mda $owner, string $first, string $last): Beneficiary
    {
        return Beneficiary::factory()->create([
            'owner_mda_id' => $owner->id,
            'first_name' => $first,
            'middle_name' => null,
            'last_name' => $last,
        ]);
    }

    private function list(User $user, string $path): TestResponse
    {
        $response = $this->withToken($user->createToken('t')->plainTextToken)->getJson("/api/v1/{$path}")->assertOk();
        $this->app['auth']->forgetGuards();

        return $response;
    }

    public function test_a_referral_names_the_person_and_both_agencies_to_the_receiver(): void
    {
        Referral::create([
            'need' => 'Cash support',
            'status' => 'created',
            'beneficiary_id' => $this->person->id,
            'from_mda_id' => $this->health->id,
            'to_mda_id' => $this->education->id,
        ]);

        $row = $this->list($this->educationUser, 'referrals')
            ->assertJsonPath('data.0.beneficiary_name', 'Hauwa Garba')
            ->assertJsonPath('data.0.from_mda.name', 'Ministry of Health')
            ->assertJsonPath('data.0.to_mda.name', 'Ministry of Education')
            ->json('data.0');

        $this->assertSame(['id', 'name'], array_keys($row['from_mda']));
        foreach (['nin', 'bvn', 'phone', 'date_of_birth', 'beneficiary'] as $field) {
            $this->assertArrayNotHasKey($field, $row);
        }
    }

    public function test_a_delivery_names_the_person_programme_and_agency_even_after_archiving(): void
    {
        $programme = Programme::factory()->create(['name' => 'Cash Transfer']);
        Benefit::factory()->create([
            'beneficiary_id' => $this->person->id,
            'programme_id' => $programme->id,
            'activity_id' => null,
            'mda_id' => $this->education->id,
        ]);
        $programme->forceFill(['archived_at' => now()])->save();

        $this->list($this->educationUser, 'benefits')
            ->assertJsonPath('data.0.beneficiary_name', 'Hauwa Garba')
            ->assertJsonPath('data.0.programme_name', 'Cash Transfer')
            ->assertJsonPath('data.0.mda.name', 'Ministry of Education');

        $this->list($this->healthUser, "beneficiaries/{$this->person->id}/benefits")
            ->assertJsonPath('data.0.programme_name', 'Cash Transfer')
            ->assertJsonPath('data.0.mda.name', 'Ministry of Education');
    }

    public function test_a_double_benefit_flag_names_the_person_and_both_agencies(): void
    {
        $delivery = fn (Mda $mda): string => Benefit::factory()->create([
            'beneficiary_id' => $this->person->id,
            'activity_id' => null,
            'mda_id' => $mda->id,
        ])->id;

        BenefitFlag::create([
            'beneficiary_id' => $this->person->id,
            'benefit_id' => $delivery($this->education),
            'related_benefit_id' => $delivery($this->health),
            'benefit_type' => 'cash',
            'from_mda_id' => $this->education->id,
            'other_mda_id' => $this->health->id,
            'status' => 'open',
            'reason' => 'Same benefit type.',
        ]);

        $this->list($this->educationUser, 'benefit-flags')
            ->assertJsonPath('data.0.beneficiary_name', 'Hauwa Garba')
            ->assertJsonPath('data.0.from_mda.name', 'Ministry of Education')
            ->assertJsonPath('data.0.other_mda.name', 'Ministry of Health');
    }

    public function test_a_grievance_does_not_name_a_person_the_handler_cannot_see(): void
    {
        foreach ([$this->healthUser, $this->educationUser] as $handler) {
            Grievance::create([
                'category' => 'other',
                'channel' => 'phone',
                'description' => 'Not paid.',
                'status' => 'open',
                'handling_mda_id' => $handler->mda_id,
                'beneficiary_id' => $this->person->id,
                'assignee_user_id' => $handler->id,
            ]);
        }

        $this->list($this->healthUser, 'grievances')
            ->assertJsonPath('data.0.beneficiary_name', 'Hauwa Garba')
            ->assertJsonPath('data.0.assignee_name', $this->healthUser->name);

        // Any id can be typed into a grievance, so the name must not answer a guess.
        $this->list($this->educationUser, 'grievances')->assertJsonPath('data.0.beneficiary_name', null);
    }

    public function test_a_household_names_its_head_with_or_without_a_designation(): void
    {
        $household = Household::factory()->create(['owner_mda_id' => $this->health->id]);
        $other = $this->person($this->health, 'Sani', 'Garba');
        foreach ([[$this->person, HouseholdRole::Head], [$other, HouseholdRole::Other]] as [$member, $role]) {
            HouseholdMembership::factory()->create([
                'household_id' => $household->id,
                'beneficiary_id' => $member->id,
                'role_in_household' => $role,
                'left_at' => null,
            ]);
        }

        // The role alone is enough.
        $this->list($this->healthUser, 'households')->assertJsonPath('data.0.head_name', 'Hauwa Garba');

        // A designation wins over the role.
        $household->update(['head_beneficiary_id' => $other->id]);
        $this->list($this->healthUser, 'households')->assertJsonPath('data.0.head_name', 'Sani Garba');

        // A deleted member leaves the household readable.
        $other->delete();
        $this->list($this->healthUser, "households/{$household->id}")->assertJsonPath('data.head_name', null);
    }
}
