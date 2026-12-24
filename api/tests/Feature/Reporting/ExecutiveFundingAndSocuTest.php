<?php

declare(strict_types=1);

namespace Tests\Feature\Reporting;

use App\Domain\Access\Enums\RoleKey;
use App\Domain\Access\Models\Mda;
use App\Domain\Access\Models\Role;
use App\Domain\Access\Models\User;
use App\Domain\Benefit\Models\Benefit;
use App\Domain\Programme\Models\Activity;
use App\Domain\Programme\Models\Programme;
use App\Domain\Registry\Models\Beneficiary;
use App\Domain\Registry\Models\Household;
use App\Domain\Reporting\Services\DashboardService;
use App\Domain\Reporting\Services\DashboardSnapshotService;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * The executive view's funding breakdown (who pays: government, development partners,
 * philanthropists), the SOCU figures, and each agency's share of target — the inputs
 * for "Top performing MDAs".
 */
class ExecutiveFundingAndSocuTest extends TestCase
{
    use RefreshDatabase;

    private Mda $mdaA;

    private Mda $mdaB;

    /** @var array<string, User> */
    private array $users = [];

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesAndPermissionsSeeder::class);

        $this->mdaA = Mda::factory()->create(['name' => 'MDA A']);
        $this->mdaB = Mda::factory()->create(['name' => 'MDA B']);

        $this->users['exec'] = $this->user(null, RoleKey::Executive);
        $this->users['officerA'] = $this->user($this->mdaA, RoleKey::MdaAdmin);

        // Two partners: one whose account belongs to an organisation (named after it),
        // one with a bare account (named after the account).
        $bank = $this->user(null, RoleKey::DevelopmentPartner, 'bank-account');
        Mda::factory()->partner($bank->id)->create(['name' => 'World Bank']);
        $unicef = $this->user(null, RoleKey::DevelopmentPartner, 'UNICEF');

        $programme = Programme::factory()->individual()->create(['status' => 'active']);
        $activity = fn (Mda $mda, int $budget, ?string $type, ?User $partner = null, int $target = 0) => Activity::factory()
            ->forProgramme($programme, $mda)
            ->create([
                'budget_amount' => $budget,
                'funding_type' => $type,
                'funding_partner_id' => $partner?->id,
                'involves_beneficiaries' => $target > 0,
                'target_beneficiaries' => $target > 0 ? $target : null,
            ]);

        $govA = $activity($this->mdaA, 500_000, 'government', null, 4);
        $bankActivity = $activity($this->mdaA, 1_000_000, 'partner', $bank);
        $activity($this->mdaB, 300_000, 'partner', $unicef, 10);
        $activity($this->mdaB, 200_000, 'individual');
        $activity($this->mdaB, 100_000, null); // recorded before funding types existed

        // Registry: three people from SOCU (two LGAs), one from an ordinary Excel file.
        $socu1 = Beneficiary::factory()->create(['owner_mda_id' => $this->mdaA->id, 'lga' => 'dutse', 'registration_source' => 'socu']);
        $socu2 = Beneficiary::factory()->create(['owner_mda_id' => $this->mdaA->id, 'lga' => 'hadejia', 'registration_source' => 'socu']);
        Beneficiary::factory()->create(['owner_mda_id' => $this->mdaB->id, 'lga' => 'dutse', 'registration_source' => 'socu']);
        $excel = Beneficiary::factory()->create(['owner_mda_id' => $this->mdaA->id, 'lga' => 'dutse', 'registration_source' => 'excel']);
        Household::factory()->create(['owner_mda_id' => $this->mdaA->id, 'registration_source' => 'socu']);
        Household::factory()->create(['owner_mda_id' => $this->mdaA->id, 'registration_source' => 'excel']);

        // socu1 served twice (one person, two deliveries); socu2 and the Excel person once.
        foreach ([[$socu1, 100_000], [$socu1, 50_000], [$socu2, 70_000], [$excel, 30_000]] as [$person, $kobo]) {
            Benefit::factory()->create([
                'beneficiary_id' => $person->id, 'programme_id' => $programme->id, 'mda_id' => $this->mdaA->id,
                'activity_id' => $govA->id, 'monetary_value' => $kobo, 'lga' => $person->lga, 'status' => 'verified',
            ]);
        }

        // The Excel person is also served through the World Bank's activity, twice.
        foreach ([10_000, 5_000] as $kobo) {
            Benefit::factory()->create([
                'beneficiary_id' => $excel->id, 'programme_id' => $programme->id, 'mda_id' => $this->mdaA->id,
                'activity_id' => $bankActivity->id, 'monetary_value' => $kobo, 'lga' => 'dutse', 'status' => 'verified',
            ]);
        }

        app(DashboardSnapshotService::class)->refreshAll();
    }

    private function user(?Mda $mda, RoleKey $role, ?string $name = null): User
    {
        return User::factory()->create([
            'mda_id' => $mda?->id,
            'role_id' => Role::where('key', $role->value)->firstOrFail()->id,
            ...($name === null ? [] : ['name' => $name]),
        ]);
    }

    /** @return array<string, mixed> */
    private function metricsFor(string $key): array
    {
        return app(DashboardService::class)->forUser($this->users[$key])['metrics'];
    }

    public function test_funding_is_split_by_who_pays_and_adds_up_to_the_budget(): void
    {
        $m = $this->metricsFor('exec');
        $funding = $m['funding'];

        $this->assertSame([
            'government' => 500_000,
            'partner' => 1_300_000,
            'individual' => 200_000,
            'unclassified' => 100_000,
        ], $funding['by_type']);
        $this->assertSame(2_100_000, $funding['total']);
        $this->assertSame($m['benefits']['budget']['allocated'], $funding['total']);
    }

    public function test_partners_are_named_and_ranked_by_what_they_committed(): void
    {
        $partners = $this->metricsFor('exec')['funding']['partners'];

        // The linked organisation's name wins over the account's.
        $this->assertSame(['World Bank', 'UNICEF'], array_column($partners, 'name'));
        $this->assertSame([1_000_000, 300_000], array_column($partners, 'committed'));
        $this->assertSame([1, 1], array_column($partners, 'funded_programmes'));
        // Net-unique through the partner's own activities: one person served twice is one.
        $this->assertSame([1, 0], array_column($partners, 'beneficiaries_served'));
    }

    public function test_an_mda_sees_only_the_funding_of_its_own_activities(): void
    {
        $funding = $this->metricsFor('officerA')['funding'];

        $this->assertSame(1_500_000, $funding['total']);
        $this->assertSame(500_000, $funding['by_type']['government']);
        $this->assertSame(1_000_000, $funding['by_type']['partner']);
        $this->assertSame(['World Bank'], array_column($funding['partners'], 'name'));
    }

    public function test_socu_counts_the_people_from_the_register_and_how_many_were_supported(): void
    {
        $socu = $this->metricsFor('exec')['socu'];

        $this->assertSame(3, $socu['registered']);
        $this->assertSame(1, $socu['households']);
        // Net-unique: socu1 was served twice but is one person. The Excel person is not counted.
        $this->assertSame(2, $socu['supported']);
        $this->assertSame(220_000, $socu['value']);
        $this->assertSame(2, $socu['lgas']);
    }

    public function test_socu_is_scoped_to_the_callers_registry(): void
    {
        $socu = $this->metricsFor('officerA')['socu'];

        $this->assertSame(2, $socu['registered']); // MDA B's SOCU person is not A's
        $this->assertSame(2, $socu['supported']);
    }

    public function test_socu_is_all_zero_when_nothing_came_from_socu(): void
    {
        Beneficiary::query()->withoutGlobalScopes()->update(['registration_source' => 'excel']);
        app(DashboardSnapshotService::class)->refreshAll();

        $this->assertSame(
            ['registered' => 0, 'households' => 0, 'supported' => 0, 'value' => 0, 'lgas' => 0],
            $this->metricsFor('exec')['socu'],
        );
    }

    public function test_each_agency_carries_the_people_it_planned_to_reach(): void
    {
        $rows = collect($this->metricsFor('exec')['mda_delivery'])->keyBy('mda');

        $this->assertSame(4, $rows['MDA A']['target']);
        $this->assertSame(3, $rows['MDA A']['reached']); // socu1, socu2, the Excel person
        $this->assertSame(10, $rows['MDA B']['target']);
    }
}
