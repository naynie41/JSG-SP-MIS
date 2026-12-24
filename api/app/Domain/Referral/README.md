# Referral

One MDA refers a beneficiary to another MDA for a specific need. The receiving MDA then
works the referral through to an outcome.

## Lifecycle

```
Created ──► Accepted ──► InProgress ──► Completed | Closed
   │           └────────────────────────► Closed
   ├──► Rejected                (final, reason required)
   └──► MoreInfoRequested ──► Created   (the referring MDA answers)
```

`ReferralStatus::canTransitionTo()` defines the allowed moves. `ReferralService` checks
each move, stamps its time and audits it. An invalid move fails with
`422 INVALID_TRANSITION`.

| Action | Who |
| --- | --- |
| create, respond-info | The referring MDA |
| accept, reject (with a reason), request-info, start, complete, close | The receiving MDA |

When the wrong party tries an action, it gets a 403.

## An accepted referral allows delivery

- **No Service Request needed.** Once the receiving MDA accepts, it may enrol the person
  and record benefits for them. The owner already agreed by referring them.
- **One check.** `Referral::authorizesDelivery()` makes the decision. It feeds both the
  enrolment check and the benefit recorder, through `ReferralAuthorizer`.
- **Ownership never moves.**
- **Outcome.** The detail view and the `complete` response list the benefits the
  receiving MDA has recorded since it accepted.

## Visibility

Both MDAs can see a referral, and so can oversight. Any other MDA gets a 404.

## Deadlines and escalation

- Each status has a time limit (`referral_sla_policies`), edited at
  `/referral-sla-policies/{status}` with `referral-sla.edit`.
- An hourly job (`EscalateOverdueReferrals`) raises the escalation level one step for
  each time limit that passes. It **never changes the status**.
- Every create and status change notifies both MDAs' referral staff. A missed deadline
  also notifies the next level in `config('sla.referral.escalation_chain')`.

## Permissions

- MDA Admin has `referral.view`, `referral.create` and `referral.edit`.
- SP Coordination, M&E Officer and Executive can view.

Tests: `tests/Feature/Referral`.
