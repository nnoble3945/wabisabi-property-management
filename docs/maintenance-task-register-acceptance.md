# Maintenance — first working increment (task register)

## Scope and basis

The initial SQL migration `sql/001_init.sql` already creates
`dbo.MaintenanceTask`, with a foreign key to `dbo.Property`.
This increment exposes those existing fields in the application.
**No SQL migration is required**, assuming the original schema has been deployed.

Designed for all three property types: primary residence, long-term rental,
and cabin. Nothing is populated or invented automatically; owners enter the
tasks they want to track.

This is the first maintenance increment, not the entire maintenance feature.

## Delivered

- New authenticated `/maintenance` workspace, linked in desktop/mobile
  navigation, the main portfolio summary, and individual property profiles.
- Three summary counts: active, overdue, and completed.
- Property and status filters; default shows active work.
- Create and edit tasks with property, title, description, due date, priority,
  status, estimated cost and actual cost.
- Quick Mark complete and Reopen actions.
- Completion timestamp is assigned server-side on completion, preserved while
  remaining complete, and cleared if reopened or moved to another status.
- Cancel tasks using the status field, without losing their history.
- Task actions use the same authorized Azure SQL API patterns as existing
  property and valuation features. Invalid IDs/payloads are rejected.
- Portfolio dashboard displays the active maintenance task count.
- Responsive card layout and phone-friendly form controls.
- The value in `ActualCost` is a maintenance observation, **not yet posted**
  to the `FinancialTransaction` ledger. Financial integration will require
  a later design to prevent double-counting.

## Current state definitions

- Active: `OPEN`, `IN_PROGRESS`, or `BLOCKED`.
- Overdue: active with `DueDate` earlier than the dashboard's current
  ISO date. A task due today is not overdue.
- Completed: `COMPLETED`; timestamp recorded by server.
- Cancelled: `CANCELLED`; retained for history but excluded from active count.
- Property profile links pre-filter the register to that property.
- All tasks are retained unless a future explicit deletion workflow is added.

## Automated tests

```powershell
npm run check
npm run build
npm run dev
```

The new `tests/maintenance.test.mjs` covers task classification, overdue
boundaries, summary counts, filtering and static endpoint/navigation contracts.
It cannot replace actual authenticated database/browser testing.

## Functional acceptance before merge

- [ ] Sign in and open **Maintenance** from both desktop and mobile navigation.
- [ ] Confirm existing property list appears; no fabricated tasks shown.
- [ ] Add a new OPEN task for each property; include a title and due date.
- [ ] Record and edit priority, status, description, estimated and actual cost.
- [ ] Filter to one property and confirm only that property's tasks appear.
- [ ] Filter Active, Overdue, Completed and All; counts and records agree.
- [ ] Verify a task due **today** is not overdue, while yesterday is overdue.
- [ ] Complete a task; verify completed date and Completed filter.
- [ ] Reopen it; verify it reappears in Active and completed date is cleared.
- [ ] Cancel a task; verify it disappears from Active but remains in All.
- [ ] From each property profile, use **View maintenance tasks**; confirm
      the target property is preselected in the register.
- [ ] Portfolio Overview's Maintenance count matches active tasks.
- [ ] Test empty states and edits at iPhone-width in Chrome device emulator.
- [ ] Confirm unauthorized API requests and invalid IDs are rejected.
- [ ] Confirm no changes to mortgage, valuation, equity or prior property CRUD.
- [ ] Confirm all lint/typechecks/unit tests and Next.js build pass.
- [ ] Merge PR and deploy via existing Azure DevOps pipeline; smoke test the
      hosted application using actual Azure SQL records.

## Next maintenance increments

1. **Recurring preventive maintenance:** explicit recurrence rule, anchor date,
   repeat frequency, controlled generation of the next occurrence, due-date
   policy, and idempotency. Requires a small additive migration.
2. **Vendors and service providers:** vendor contact/dossier and task assignment;
   avoid embedding contacts in free-form notes.
3. **Inspection findings and follow-up:** capture inspector findings as tasks
   and associate evidence/documents once storage is implemented.
4. **Expense integration:** link actual maintenance costs to financial ledger
   entries with clear accounting treatment and no duplicate expense posting.
5. Optional reminders/notifications when the scheduling feature is ready.

## Azure Boards

The actual maintenance story ID was not included in the current request.
Reference the correct work item in PR #8 and commits once provided. This PR
does not change the status of US23, which remains active for financials.
