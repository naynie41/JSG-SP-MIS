<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use Illuminate\Support\Facades\File;
use Tests\TestCase;

/**
 * The MDA-scope bypass surface, pinned (NFR-SEC-02, SECURITY.md §3).
 *
 * `withoutGlobalScope(MdaScope::class)` is a legitimate and necessary tool — system
 * jobs run unauthenticated, the programme catalogue is global by design, and the
 * governed cross-MDA seams have to reach across MDAs to do their job. It is also the
 * single easiest way to leak another MDA's data by accident.
 *
 * Reading all ~185 call sites once, as pass 1 did, verifies the code on that day and
 * nothing afterwards. This test makes the surface a tracked quantity instead: the set of
 * FILES permitted to bypass is an allow-list, so introducing a bypass in a new file
 * fails here and has to be argued for rather than merged quietly.
 *
 * It deliberately checks files, not counts — adding a bypass inside a file that already
 * governs its access is ordinary work; opening a bypass somewhere new is a decision.
 */
class ScopeBypassSurfaceTest extends TestCase
{
    /**
     * Files permitted to bypass the global MDA scope, grouped by why.
     *
     * @var array<string, list<string>>
     */
    private const ALLOWED = [
        // Unauthenticated execution context: a queue worker or scheduler has no user, so
        // the scope cannot resolve one. Each carries its own explicit constraint.
        'system jobs, schedulers and console commands' => [
            'Console/Commands/PerfBenchmark.php',
            'Domain/Benefit/Jobs/CommitBenefitImport.php',
            'Domain/Benefit/Jobs/ParseBenefitImport.php',
            'Domain/Grievance/Jobs/EscalateOverdueGrievances.php',
            // The nightly activity-lifecycle sweep. It runs on the scheduler with no
            // authenticated user, and its whole job is to look at EVERY MDA's ended
            // activities — scoped, it would see none and silently do nothing. It writes
            // only a status transition, reads no beneficiary data, and refuses anything
            // with an unanswered request-to-serve.
            'Domain/Programme/Jobs/CompleteEndedActivities.php',
            'Domain/Referral/Jobs/EscalateOverdueReferrals.php',
            'Domain/Registry/Jobs/CommitImportBatch.php',
            'Domain/Registry/Jobs/ParseImportBatch.php',
            // A one-off data repair for names doubled by imports made before the
            // full-name split existed. Runs from the console with no authenticated user,
            // so there is no MDA to scope to, and the damage it fixes is not confined to
            // one MDA. It reads and writes ONLY the two name fields of rows it can prove
            // are doubled, exposes nothing (its report is token counts, never names), and
            // audits every record it touches.
            'Domain/Registry/Support/RepairDoubledNames.php',
            // Fills in birth dates lost by earlier Excel imports, from the original files. Runs
            // from the console with no authenticated user, and the loss spans MDAs. It writes
            // only an empty `date_of_birth`, only on the person the import row created, reports
            // counts alone, and audits every record it touches.
            'Domain/Registry/Support/RecoverBirthDates.php',
            'Domain/Reporting/Jobs/GenerateReport.php',
            'Domain/Reporting/Listeners/DeliverScheduledReport.php',
            'Domain/Sync/Jobs/RunSyncConnector.php',
            'Domain/Sync/Services/SyncEngine.php',
            // The connector's target activity (activity-first). Resolved on the queue,
            // where there is no authenticated user for the scope to resolve against, so
            // the implicit scope would hide the activity from the engine that must bind
            // to it. It widens nothing: the activity is constrained to the connector's
            // OWN MDA when it is set, and the relation reads a name and a creator id.
            'Domain/Sync/Models/SyncConnector.php',
            'Domain/Notification/Listeners/NotificationSubscriber.php',
            'Domain/Notification/Services/BroadcastService.php',
            'Domain/Privacy/Services/RetentionService.php',
            'Http/Controllers/Api/V1/HealthController.php',
            // Connector administration is System-Admin territory (`sync.view`/`sync.run`)
            // and connectors span MDAs by design. The only unscoped reads are the
            // confirming USER's name — the person accountable for a standing mapping
            // approval, who need not belong to the connector's MDA.
            'Http/Controllers/Api/V1/Sync/SyncController.php',
        ],
        // The duplicate/serve seam: matching MUST see across MDAs or the registry would
        // duplicate people. These return reveal-only data, never a full profile.
        'duplicate matching + reveal-only serve seam' => [
            'Domain/Benefit/Imports/BenefitDeliveryRowValidator.php',
            'Domain/Benefit/Services/BeneficiaryRevealPresenter.php',
            'Domain/Registry/Services/BeneficiaryLookupService.php',
            // Resolves the matched record behind a flagged import row. It must read across
            // MDAs — the whole point of a duplicate is that the other record belongs to
            // someone else — and emits BeneficiaryRevealResource only: name, owner MDA,
            // LGA, status. Never NIN, BVN or phone.
            'Domain/Registry/Services/MatchRevealAssembler.php',
            'Domain/Registry/Services/CandidateGatherer.php',
            'Domain/Registry/Services/DeterministicDuplicateFinder.php',
            'Domain/Registry/Support/UniqueIdentifier.php',
            'Domain/Registry/Services/BeneficiaryRegistrar.php',
            'Domain/Registry/Services/HouseholdIngestionService.php',
            'Domain/Registry/Services/ImportCommitter.php',
            'Http/Controllers/Api/V1/Registry/ActivityImportController.php',
            'Http/Controllers/Api/V1/Registry/ImportBatchController.php',
            'Http/Controllers/Api/V1/Registry/BeneficiaryRoutingController.php',
            'Http/Requests/Registry/UploadImportRequest.php',
            // Mapping templates are resolved for the BATCH's owning MDA, which is not
            // necessarily the acting user's scope (the parse job runs on the queue with
            // no authenticated user at all). Every query is filtered on
            // `owner_mda_id = $batch->owner_mda_id`, so the scope is re-applied
            // explicitly rather than widened.
            'Domain/Registry/Services/ImportMappingService.php',
        ],
        // Governed cross-MDA sharing: every one of these resolves through
        // DataSharingGuard or an owner-approval flow before releasing anything.
        'governed cross-MDA sharing' => [
            'Domain/Registry/Services/ServiceRequestService.php',
            // A service request is cross-MDA by definition: the requester's ACTIVITY has
            // to be readable by the OWNER MDA's approver, or they would be deciding
            // whether to allow a delivery they cannot see. The bypass covers that one
            // relation and exposes an activity NAME — never beneficiary data, which stays
            // behind the approval this record exists to obtain.
            'Domain/Registry/Models/ServiceRequest.php',
            'Domain/Registry/Services/OwnershipTransferService.php',
            'Domain/Referral/Services/ReferralService.php',
            'Domain/Referral/Models/Referral.php',
            'Domain/Benefit/Services/BenefitRecorder.php',
            'Domain/Benefit/Policies/BenefitPolicy.php',
            // Revoking a read grant: the grant is ScopedToMda on the GRANTED mda_id, so
            // the scope hides it from the owner MDA entitled to revoke it. The policy
            // reads the beneficiary's owner unscoped precisely to compare against it —
            // it widens nothing; it is the check that decides who may act.
            'Domain/Registry/Policies/OwnerMdaPolicy.php',
            // Archiving a global catalog programme must first see EVERY activity still
            // running under it — and those almost always belong to other MDAs. Scoped,
            // a catalog admin would see none, archive the programme, and strand all of
            // them against an entry nobody can select. Like OwnerMdaPolicy this widens
            // nothing: it is the check that BLOCKS an action. It releases an activity
            // name, status and owning-MDA name to a catalog admin (System Administrator
            // / SP Coordination) — both of which already hold `cross-mda.view`, so the
            // implicit scope would not have constrained them anyway. No beneficiary
            // data is touched.
            'Domain/Programme/Services/ProgrammeArchiver.php',
            // The same shape for activities. It counts unanswered requests-to-serve on
            // an activity, and those are raised BY OTHER MDAs — scoped, the owner would
            // count zero and file the activity away with another agency's request still
            // queued against it. Like the archiver above, the bypass feeds a check that
            // BLOCKS an action and never widens one, and it reads a count only: no
            // beneficiary row, field or identifier is returned.
            'Domain/Programme/Services/ActivityArchiver.php',
            'Http/Controllers/Api/V1/Registry/BeneficiaryController.php',
            'Http/Controllers/Api/V1/Registry/ServiceRequestController.php',
            'Http/Controllers/Api/V1/Registry/OwnershipTransferController.php',
            'Http/Controllers/Api/V1/Sharing/DataSharingController.php',
            'Domain/Privacy/Services/SubjectAccessAssembler.php',
            // Names beside a record the caller may already read: the other agency on a
            // referral, the person a delivery or a flag is about. The rows themselves are
            // still bounded by MdaScope, ReferralScope or the flag query; this only stops
            // the screen showing an id where the name belongs. Each resource emits the
            // NAME and nothing else, pinned by DisplayNamesTest. Every caller is listed
            // here too, because the test treats a NameLookup call as a bypass.
            'Support/NameLookup.php',
            'Http/Controllers/Api/V1/Benefit/BenefitFlagController.php',
            'Http/Controllers/Api/V1/Referral/ReferralController.php',
        ],
        // Oversight/aggregate reporting: scope is re-applied as an explicit
        // DashboardScope constraint instead of the implicit global scope.
        'scope-resolved reporting + aggregates' => [
            'Domain/Reporting/Gis/GisCoverageService.php',
            'Domain/Reporting/Reports/AdHoc/AdHocReportBuilder.php',
            // The segment builder. It drops the implicit scope because a report runs on
            // the queue with no authenticated user, where that scope resolves to nothing
            // — and replaces it with the DashboardScope captured at request time, applied
            // BEFORE any user filter so a filter can only ever narrow within it. The
            // export matrix (rows vs counts, masking) is enforced separately by
            // SegmentAccess.
            'Domain/Reporting/Segments/SegmentQueryBuilder.php',
            // Resolves an owner-MDA name for a chart label, and reads back the rows the
            // query builder already bounded.
            'Domain/Reporting/Segments/SegmentReportService.php',
            'Domain/Reporting/Reports/ReportBuilder.php',
            'Domain/Reporting/Services/AdminOrganizationService.php',
            'Domain/Reporting/Services/AdminSummaryService.php',
            'Domain/Reporting/Services/DashboardMetricsService.php',
            'Domain/Reporting/Services/DashboardScopeResolver.php',
            'Domain/Reporting/Services/DashboardSnapshotService.php',
            'Domain/Reporting/Services/MdaActionRequiredService.php',
            // Monthly project report. Same reason as the segment builder: it runs on the
            // queue with no authenticated user, so the implicit MDA scope would resolve
            // to nothing and the report would come out empty. It replaces it with the
            // DashboardScope captured on the run, applied as an explicit
            // `whereIn(owner_mda_id, scope->mdaIds)` before anything else — so the widest
            // it can ever read is exactly the scope the requester held when they asked.
            // `test_another_mdas_activity_never_appears` pins that.
            'Domain/Reporting/Services/MonthlyProjectService.php',
            'Domain/Reporting/Services/ReportScheduleService.php',
            'Domain/Benefit/Services/LedgerAggregator.php',
            'Domain/Benefit/Services/DoubleDippingDetector.php',
            'Domain/Graduation/Services/GraduationProgressService.php',
            'Domain/Registry/Export/BeneficiaryListExport.php',
        ],
        // Global-by-design records: the programme catalogue is unowned (§10), and these
        // resolve catalogue/partner/household references that are not MDA-scoped.
        'global catalogue + unowned references' => [
            'Domain/Programme/Rules/IsFundingPartner.php',
            // An activity's funding partner is a Development Partner account, which
            // belongs to no MDA — scoped, the relation would return nothing to the MDA
            // whose activity names that partner. It reads the one account whose id is
            // already on the activity; callers present the name only.
            'Domain/Programme/Models/Activity.php',
            // The partner picker on the activity form. Lists active Development Partner
            // accounts (id and name, never email) to a user who can create or edit an
            // activity; partners hold no MDA, so the scope would list none of them.
            'Http/Controllers/Api/V1/Programme/ActivityFundingPartnerController.php',
            'Domain/Programme/Services/EnrollmentService.php',
            'Domain/Programme/Services/ProgrammeMatcher.php',
            'Domain/Programme/Services/ProgrammeMatchingRouter.php',
            'Domain/Registry/Models/Beneficiary.php',
            'Domain/Registry/Services/HouseholdMembershipService.php',
            'Http/Controllers/Api/V1/Benefit/BenefitController.php',
            'Http/Controllers/Api/V1/Benefit/BenefitImportController.php',
            'Http/Controllers/Api/V1/Programme/ActivityController.php',
            'Http/Controllers/Api/V1/Programme/EnrollmentController.php',
            'Http/Controllers/Api/V1/Registry/BeneficiaryDocumentController.php',
            'Http/Controllers/Api/V1/Registry/HouseholdController.php',
            'Http/Controllers/Api/V1/Registry/HouseholdMemberController.php',
            'Http/Resources/ActivityDetailResource.php',
            // A partner organisation's FUNDER account, for an org that both funds and
            // implements. The account is state-level and holds no MDA, so a scoped
            // relation returns nothing to the very organisation it belongs to. It
            // reads one user row whose id the organisation already stores, and is
            // presented as a name — never an email, never as access to that account.
            'Domain/Access/Models/Mda.php',
            // Resolving the organisation that will OWN an activity, to refuse
            // government funding of a partner's own work. On an edit the owner is the
            // stored activity's, which the caller's scope would hide from the check
            // precisely when the check matters; the lookup reads ownership and type
            // only, and its single output is a validation error.
            'Http/Requests/Programme/Concerns/ValidatesFunding.php',
            // Checking that a funder account is not already claimed by ANOTHER
            // organisation, which by definition is one the caller cannot see. It
            // reads a single name to put in the error message, and only for an
            // account id the administrator just chose from a list they may already
            // read; its one output is a validation message.
            'Http/Requests/Access/Concerns/LinksFunderAccount.php',
            // Assigning catalogue programmes to MDAs (§10, revised 2026-11-05). Two
            // unscoped reads, both of them the point of the feature rather than a way
            // around it:
            //
            //  - the MDA being configured, which is by definition not the caller's own
            //    (an administrator holds no `mda_id` at all), resolved only AFTER
            //    ProgrammePolicy::assign has restricted this to catalogue admins;
            //  - the activities that block an unassignment, which usually belong to
            //    ANOTHER organisation. Scoped, a catalogue admin would see an empty
            //    list, unassign the programme, and strand every one of them — the same
            //    reason ProgrammeArchiver drops the scope for the same check.
            //
            // Neither releases beneficiary data: the reads are an organisation's name
            // and type, and activity names with their status. This is also the surface
            // that NARROWS what an MDA may deliver, so its own queries are scoped on
            // `mda_id` explicitly everywhere it matters.
            'Domain/Programme/Services/ProgrammeAssignmentService.php',
            'Http/Controllers/Api/V1/Programme/MdaProgrammeAssignmentController.php',
        ],
    ];

    /** @return list<string> */
    private function allowed(): array
    {
        return array_merge(...array_values(self::ALLOWED));
    }

    /** Every app file that bypasses the global MDA scope, as repo-relative paths. */
    /** @return list<string> */
    private function bypassingFiles(): array
    {
        $found = [];

        foreach (File::allFiles(app_path()) as $file) {
            if ($file->getExtension() !== 'php') {
                continue;
            }
            $source = (string) File::get($file->getRealPath());

            // This test guards the MDA boundary specifically. Removing the ARCHIVED
            // scope is a different concern — it releases retired rows into a history
            // view, never another MDA's data — so those calls are discounted before
            // looking for a bypass. They are stripped rather than allow-listed so the
            // ALLOWED list keeps meaning "reviewed cross-MDA read"; filling it with
            // entries that never crossed an MDA boundary would dilute the signal it
            // exists to give.
            //
            // Everything else still counts, including `withoutGlobalScopes()` (which
            // drops ALL scopes, MdaScope among them) and any call whose argument is
            // not literally ArchivedScope::class.
            $source = str_replace(
                ['withoutGlobalScope(ArchivedScope::class)', 'withoutGlobalScope(\App\Domain\Shared\Scopes\ArchivedScope::class)'],
                '',
                $source,
            );

            // NameLookup::across() lifts the scope on its caller's behalf, so a file that
            // uses it bypasses just as surely as one that names the scope.
            if (! str_contains($source, 'withoutGlobalScope') && ! str_contains($source, 'NameLookup::across')) {
                continue;
            }
            $found[] = str_replace('\\', '/', substr($file->getRealPath(), strlen(app_path()) + 1));
        }

        sort($found);

        return $found;
    }

    public function test_no_new_file_bypasses_mda_scoping_without_review(): void
    {
        $unreviewed = array_values(array_diff($this->bypassingFiles(), $this->allowed()));

        $this->assertSame([], $unreviewed, implode("\n", [
            'A file outside the reviewed set bypasses the global MDA scope:',
            '  '.implode("\n  ", $unreviewed),
            '',
            'This is not automatically wrong — but it releases data the scope would',
            'otherwise bound, so it needs a reason. Add it to the group in',
            'ScopeBypassSurfaceTest::ALLOWED that matches WHY, or remove the bypass.',
        ]));
    }

    public function test_the_allow_list_has_no_stale_entries(): void
    {
        // A file that stopped bypassing should leave the list, so the list keeps
        // describing the real surface rather than accumulating history.
        $stale = array_values(array_diff($this->allowed(), $this->bypassingFiles()));

        $this->assertSame([], $stale, 'these files no longer bypass the scope: '.implode(', ', $stale));
    }

    public function test_the_allow_list_is_free_of_duplicates(): void
    {
        // The same file listed under two justifications means one of them is wrong.
        $allowed = $this->allowed();

        $this->assertSame(count($allowed), count(array_unique($allowed)));
    }
}
