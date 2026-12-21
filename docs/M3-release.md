# QuickBook M3 release and discussion guide

## Reproduce the demonstration

Follow the [README](../README.md) with an isolated development database. Keep tests on the separate quickbook_test database. The seed prints the Berlin date to enter. Start the compiled backend and UI as described in the [bonus guide](bonuses.md).

1. As the customer, compare Haircut and Beard Trim for the printed date. Switch dates to demonstrate an empty day. Use Haircut at 09:00 for the next step.
2. Reserve the slot. Show the pending reference, the missing slot and the customer’s bookings. Cancel it and show the slot again.
3. As staff, confirm the seeded 09:30 pending appointment and demonstrate that overlapping slots are rejected. Current completion rules check assignment and status only. They permit early completion. Do not mark a real future appointment complete.
4. Show the admin list, the [security tests](../backend/tests/integration/security.test.ts) and the [requirement map](M3-traceability.md). Use the [local SMTP demo](M2-feedback.md) for live delivery and the mocked tests for both flag states.
5. For performance run the README command while both services have free slots. Use the printed date explicitly if the seed ran on an earlier day.

## Evidence and personal discussion prompts

| Contributor | Evidence | Question to rehearse |
|---|---|---|
| Ali | [Availability](https://github.com/Ali-Zaher-1/QuickBook/pull/9), [bonuses](https://github.com/Ali-Zaher-1/QuickBook/pull/23), [decision table](FR3-decision-table.md) | Why calculate both Berlin midnight boundaries separately? DST can make the day 23 or 25 hours. Show FR3-T07 and FR3-T11. |
| Mahmoud | [Customer reservations](https://github.com/Ali-Zaher-1/QuickBook/pull/14), [booking tests](../backend/tests/integration/bookings.test.ts) | How can two simultaneous requests yield only one reservation? Show the partial unique index on non-cancelled slot IDs and the concurrent customer test. Explain why cancellation permits rebooking. |
| Shady | [M3 notification tests](https://github.com/Ali-Zaher-1/QuickBook/pull/24), [Staff and notifications](https://github.com/Ali-Zaher-1/QuickBook/pull/16), [staff tests](../backend/tests/integration/staff.database.test.ts), [email tests](../backend/tests/unit/notifications.test.ts) | How are overlapping appointments prevented? Explain the staff lock, transition checks, disabled flag and how a repeated message is handled. In-memory duplicate protection expires on restart or eviction. |
| Omar | [Access control](https://github.com/Ali-Zaher-1/QuickBook/pull/19), [security tests](../backend/tests/integration/security.test.ts) | Distinguish invalid authentication (401) from forbidden access (403). Trace one request from token verification to current role and resource ownership. |

Suggested 40 minutes: 5 for setup and architecture, 6 per member for code and tests, 6 for the integrated demo and 5 for questions. Each member should explain their actual contributions, including any team changes made after their original PR.

## Release verification

After the booking State refactor, [206 backend tests passed](evidence/M3-live-tests.txt) across 16 suites (177 standard and 29 dedicated database cases). The [browser journey](booking-verification.md) also passed the immediate cancellation and failed history checks.

### Earlier release baseline

On 21 December 2026 a temporary PostgreSQL 19 instance received eight slots and four bookings after two executions of the services seed. Seven slots were future appointments. Chromium verified customer login, three Haircut times and selection on the printed date. Both TypeScript checks passed. The 173 standard cases and 29 dedicated database cases passed across 16 suites. The local 50-user run succeeded on all 1,000 requests with p95 of 38.99 ms. See [run output](evidence/M3-release.txt). CI also checks the demo seed in its own schema.

## Team checks before submission

- Rehearse the [four M2 feedback items](M2-feedback.md). The supplied feedback did not request a timing restriction on completion.
- Have a teammate inspect the release diff, rerun a relevant test and submit a GitHub review with actual findings. Link the review in the submission notes.
- Each contributor should verify their attribution and AI disclosures in the README and staff guide. ChatGPT also assisted with the release seed, automation, verification and documentation.
- Confirm the chosen release revision, rerun on the presentation laptop, and submit code and documentation through the course Google Form. Keep credentials, dependency folders and private databases outside the archive.
