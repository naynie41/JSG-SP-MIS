<?php

declare(strict_types=1);

namespace App\Domain\Registry;

use App\Domain\Access\Enums\PermissionAction;
use App\Domain\Access\Support\PermissionRegistry;
use App\Domain\Programme\Services\ProgrammeMatchingRouter;
use App\Domain\Registry\Contracts\BeneficiaryRouter;
use App\Domain\Registry\Contracts\DuplicateChecker;
use App\Domain\Registry\Enums\RegistrationSource;
use App\Domain\Registry\Imports\Adapters\DefaultImportAdapter;
use App\Domain\Registry\Imports\Adapters\KoboAdapter;
use App\Domain\Registry\Imports\Adapters\OdkAdapter;
use App\Domain\Registry\Imports\Adapters\SourceAdapterRegistry;
use App\Domain\Registry\Models\Beneficiary;
use App\Domain\Registry\Models\BeneficiaryDocument;
use App\Domain\Registry\Models\BeneficiaryServiceGrant;
use App\Domain\Registry\Models\Household;
use App\Domain\Registry\Models\ImportBatch;
use App\Domain\Registry\Models\ServiceRequest;
use App\Domain\Registry\Policies\BeneficiaryDocumentPolicy;
use App\Domain\Registry\Policies\BeneficiaryPolicy;
use App\Domain\Registry\Policies\HouseholdPolicy;
use App\Domain\Registry\Policies\ImportBatchPolicy;
use App\Domain\Registry\Policies\OwnerMdaPolicy;
use App\Domain\Registry\Services\NullDuplicateChecker;
use App\Domain\Registry\Support\RecoverBirthDates;
use App\Domain\Registry\Support\RepairDoubledNames;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

/**
 * Wires the Registry domain: its permissions, the beneficiary authorization
 * policy (owner-only edit, FR-OWN-02), and the auto-route extension point
 * (FR-OWN-04, no-op until Phase 4).
 */
class RegistryServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Programme matching (FR-OWN-04): suggest-then-confirm auto-routing.
        $this->app->bind(BeneficiaryRouter::class, ProgrammeMatchingRouter::class);

        // Fuzzy duplicate matching binds a real checker here in Phase 3.
        $this->app->bind(DuplicateChecker::class, NullDuplicateChecker::class);

        // Hybrid-registry source adapters (PRD FR-REG-02). Add a new inbound
        // source (e.g. a government system) by registering its adapter here.
        $this->app->singleton(SourceAdapterRegistry::class, function (): SourceAdapterRegistry {
            $registry = new SourceAdapterRegistry;
            $registry->register(new DefaultImportAdapter(RegistrationSource::Excel));
            $registry->register(new DefaultImportAdapter(RegistrationSource::Csv));
            $registry->register(new KoboAdapter);
            $registry->register(new OdkAdapter);
            // External/source-system synchronization (FR-DSH-02) reuses the same
            // field-mapping adapter; a bespoke adapter can replace these when a real
            // SOCU/government-system schema is known.
            $registry->register(new DefaultImportAdapter(RegistrationSource::Socu));
            $registry->register(new DefaultImportAdapter(RegistrationSource::GovernmentSystem));

            return $registry;
        });
    }

    public function boot(): void
    {
        $this->registerPermissions($this->app->make(PermissionRegistry::class));
        Gate::policy(Beneficiary::class, BeneficiaryPolicy::class);
        Gate::policy(Household::class, HouseholdPolicy::class);
        Gate::policy(ImportBatch::class, ImportBatchPolicy::class);
        Gate::policy(BeneficiaryDocument::class, BeneficiaryDocumentPolicy::class);
        Gate::policy(ServiceRequest::class, OwnerMdaPolicy::class);
        // The grant an acceptance opens is governed by the same owner-MDA authority that
        // decided the request, so it shares the policy (FR-OWN-07 revocation).
        Gate::policy(BeneficiaryServiceGrant::class, OwnerMdaPolicy::class);

        if ($this->app->runningInConsole()) {
            $this->commands([RepairDoubledNames::class, RecoverBirthDates::class]);
        }
    }

    private function registerPermissions(PermissionRegistry $registry): void
    {
        $registry
            ->register('beneficiary', PermissionAction::View, 'View beneficiaries')
            ->register('beneficiary', PermissionAction::Create, 'Register beneficiaries')
            ->register('beneficiary', PermissionAction::Edit, 'Edit beneficiary core profile (owner MDA only)')
            ->register('beneficiary', PermissionAction::Export, 'Export beneficiaries')
            ->register('beneficiary', PermissionAction::Approve, 'Request/approve ownership transfer')
            // Right-of-access (DSAR, NFR-PRV-01): export a subject's full record +
            // benefit history, UNMASKED. A data-controller (owner-MDA) obligation;
            // granting it to any non-owner role is a DPO decision.
            ->register('beneficiary', PermissionAction::AccessRequest, 'Fulfil a data-subject access request (full record export)')
            ->register('beneficiary-lookup', PermissionAction::View, 'Look up beneficiaries across MDAs (reveal fields only)')
            // Unmask NIN/BVN in exports (SECURITY.md — Export of beneficiary data).
            // System Administrator only by default (via implicit all-permissions);
            // NEVER bundled into any role. Without it, every export masks identifiers
            // exactly as the on-screen list does.
            ->register('export', PermissionAction::RevealPii, 'Reveal beneficiary NIN/BVN in exports (unmasked)')
            ->register('household', PermissionAction::View, 'View households')
            // No `household.create`: households are formed by source ingestion from the
            // household-reference field (Decisions §8), never by a create action. A
            // permission nothing can consume makes the RBAC set claim a capability the
            // system does not have.
            ->register('household', PermissionAction::Edit, 'Edit households');
    }
}
