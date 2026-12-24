# Grievance

Staff log grievances on behalf of beneficiaries. Citizens can't submit grievances
themselves. One MDA handles each grievance, within a deadline set per category.

## Lifecycle

```
Open ──► Assigned ──► InProgress ──► Resolved ──► Closed
  │          └──────────────┴───────────► Closed
  └──► Closed
```

`GrievanceStatus::canTransitionTo()` defines the allowed moves. `GrievanceService`
checks every move, stamps its time and audits it. An invalid move fails with
`422 INVALID_TRANSITION`. Resolving a grievance requires notes.

## Handling

- **Log it:** `POST /grievances` with a category, channel, description and an optional
  `beneficiary_id`. The handling MDA is the MDA of the staff member who logs it.
- **Assign it:** `/assign` to a user in the handling MDA. The assignee is notified.
- **Work it:** `/start`, `/resolve` and `/close`.
- Only the handling MDA and oversight can see a grievance. Other MDAs get a 404.

## Deadlines and escalation

- Each category has a resolution deadline in hours (`grievance_sla_policies`), edited
  by anyone with `grievance-sla.edit`. A category with no row has no deadline.
- An hourly job (`EscalateOverdueGrievances`) flags unresolved grievances that are past
  their deadline. They move up the chain in `config/sla.php` one level for each window
  that passes: first the handling MDA's admins, then State coordination.
- Escalation **never closes a grievance**.

## Notifications

| When | Who is told |
| --- | --- |
| A grievance is assigned | The assignee |
| A grievance is resolved | The handling MDA's grievance team and the person who logged it |
| A deadline is missed | The handling MDA's team and the next level in the chain |

## Permissions

- MDA Admin has `grievance.view`, `grievance.create` and `grievance.edit`.
- SP Coordination, M&E Officer and Executive can view.
- SP Coordination also has `grievance-sla.edit`.

Tests: `tests/Feature/Grievance`.
