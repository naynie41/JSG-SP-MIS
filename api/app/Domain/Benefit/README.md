# Benefit

The benefit ledger. It records that a benefit was delivered. **JIG-SPOTS never moves
money.** `monetary_value` is stored as data, in kobo (integer minor units of NGN).

## Where things are

| Piece | What it does |
| --- | --- |
| `Models/Benefit` | One ledger entry. It is scoped on `mda_id`, the delivering MDA, which may differ from the beneficiary's owner |
| `Enums/BenefitType` | `cash`, `food`, `agricultural_input`, `training`, `health`, `education`, `cash_for_work`, `other` |
| `Enums/BenefitStatus` | `recorded`, `verified`, `reversed` |
| `Services/BenefitRecorder` | Records a delivery and its verification in one transaction |
| `Services/DeliveryAuthorization` | Decides whether a non-owner MDA may deliver |
| `Services/LedgerAggregator` | The only place ledger totals are computed |
| `Services/DoubleDippingDetector` | Flags the same benefit type given by different MDAs |
| `Services/BeneficiaryRevealPresenter` | Fills the programmes and benefits sections of the duplicate-match reveal |
| `Policies/BenefitPolicy` | The delivering MDA records and verifies. The delivering MDA, the owner MDA and oversight can read |

## Recording a delivery

- The delivering MDA is the signed-in user's MDA.
- The beneficiary must have an open enrolment in the programme. Otherwise the request
  fails with `422 NOT_ENROLLED`.
- **Delivering to someone another MDA owns** needs one of two authorisations: an accepted
  Service Request, or an accepted Referral. Without either, the request fails with
  `409 DELIVERY_NOT_AUTHORIZED`. Which one allowed the delivery is audited
  (`benefit.delivery_authorized`). Ownership never changes.
- Each authorisation type is a `DeliveryAuthorizer` registered under a container tag. The
  Referral domain registers its own, so the recorder doesn't need to change.

## Verification

`field_confirmation` and `signature` work. `signature` needs a `verification_reference`.

`otp` and `biometric` are recognised but return `422 VERIFICATION_UNAVAILABLE`. They need
an SMS gateway and a biometric or NIMC link, and neither exists. Never fake a result.

If verification fails when a delivery is recorded, the whole record is rolled back. To
enable a method later, bind a real implementation in `BenefitServiceProvider`.

## Who can see the ledger

- `GET /beneficiaries/{id}/benefits` returns a person's full history across MDAs. The
  owner MDA, any MDA that delivered to them, and oversight can read it.
- `GET /benefits` returns an MDA's own deliveries. Oversight sees all of them.
- In the duplicate-match reveal, exact amounts are masked for everyone except the owner
  MDA and oversight.

## Double dipping

A flag is raised when the same benefit type reaches the same person from different MDAs
within a rule's time window.
- The flag **never blocks a delivery**.
- Rules are edited through `/double-dipping-rules` (System Administrator and SP
  Coordination).
- The seeded rule covers all benefit types over 30 days.
- Either MDA involved, or oversight, reviews flags at `/benefit-flags`.

## Totals and budget

All totals go through `LedgerAggregator`, which runs on the scoped model and leaves out
reversed entries.
- `GET /benefits/aggregate?group_by=` groups by programme, activity, MDA, LGA, ward,
  beneficiary or benefit type.
- `GET /programmes/{id}/budget` and `GET /activities/{id}/budget` return allocated
  against utilised.

The LGA and ward are copied onto each benefit when it is recorded, so grouping by place
needs no join.

## Bulk delivery

Upload an Excel or CSV delivery list for an activity at `/benefit-imports`. The flow is
upload, then preview, then confirm, and it uses the same import steps as the registry.
- Rows refer to **existing** people by `beneficiary_id`, `nin` or `bvn`. A bulk delivery
  never creates beneficiaries.
- Rows that don't match anyone, or match someone who isn't enrolled, are errors.
- Every valid row goes through `BenefitRecorder`, so the same rules apply as for a single
  delivery.
- Each committed row is stamped with its `benefit_id`, so re-running a list never records
  a delivery twice.

## Permissions

`benefit.view`, `benefit.create` (record and bulk upload) and `benefit.approve` (verify).
MDA Admin has all three. Oversight roles and Development Partner can only view.

Tests: `tests/Feature/Benefit`.
