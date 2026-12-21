# QuickBook M3 test traceability

The four stories below follow the M1 scope. Test paths are relative to [backend/tests](../backend/tests). Each row describes an observable outcome. Names in parentheses identify specific cases or scenarios.

| Story and requirement | Expected outcome | Evidence |
|---|---|---|
| US01 · Browse services · FR2 | Customers see active service details only. | [HTTP FR2-T01–04](../backend/tests/integration/services.test.ts), [DB-FR2-01](../backend/tests/integration/services.database.test.ts), TC-01 |
| US01 · Find appointments · FR3 | Only future, free slots for the requested service and Berlin date appear in time order. | [UNIT-FR3-01–04](../backend/tests/unit/serviceService.test.ts), [FR3-T01–05, T09](../backend/tests/integration/availability.test.ts), [DB-FR3-01–07](../backend/tests/integration/services.database.test.ts), TC-02–05 |
| US01 · Validate inputs · NFR5 | Reject invalid dates and IDs before querying. Accept valid boundary inputs. | [FR3-T06–08, T10–11](../backend/tests/integration/availability.test.ts), TC-06–08 |
| US01 · Availability speed · NFR3 | At least 95% finish successfully in one second under 50 simulated users. | [NFR3-T01 results and limits](NFR3-performance.md) |
| US02 · Reserve a slot · FR4, NFR2 | A reservation starts pending. Only one concurrent customer can reserve a slot. | [Booking HTTP and PostgreSQL tests](../backend/tests/integration/bookings.test.ts) (pending, conflicting and concurrent reservations), TC-05 |
| US03 · Manage own bookings · FR4, NFR1 | Only owners can list and cancel their bookings. Cancellation releases a slot until another reservation exists. | [Ownership and E2E-CUSTOMER-01](../backend/tests/integration/bookings.test.ts), [decision rules 5 and 7](FR3-decision-table.md), TC-05 |
| US04 · Manage schedule · FR5 | Staff see assigned bookings, prevent overlapping availability and respect terminal states. | [Staff API](../backend/tests/integration/staff.test.ts), [staff database](../backend/tests/integration/staff.database.test.ts), [status transitions](../backend/tests/unit/bookingStatus.test.ts) |
| US02–04 · Notification feature flag / NFR4 | Mail is suppressed safely when OFF, missing, invalid or unreadable; booking and staff permissions are unaffected. | [M3-FLAG-01/02](../backend/tests/unit/notifications.test.ts), [M3-NOTIFY-02](../backend/tests/integration/staffNotifications.database.test.ts), M3-MAN-09 |
| US02, US04 · Asynchronous delivery / NFR4, FR5 | A failed send leaves the booking committed; assigned staff can update it; duplicate event does not resend in-process. | [M3-NOTIFY-01/03](../backend/tests/integration/staffNotifications.database.test.ts), M3-MAN-10/11 |

[Member 4 manual case details](M3-shady-manual-tests.md) · [TDD and verification](M3-shady-tdd.md).

## Shared controls

- FR1 and NFR1 support all stories. [Authentication](../backend/tests/integration/auth.test.ts) and [middleware](../backend/tests/unit/authMiddleware.test.ts) cover authentication and role checks. Ownership is checked separately in the booking suite.
- US02–04 use booking events. [Notification tests](../backend/tests/unit/notifications.test.ts) cover enabled, disabled and unavailable configuration and delivery failures. These tests do not demonstrate delivery to an external inbox.
- NFR4 requires code review. Inspect the [staff module](../backend/src/staff) and [notification module](../backend/src/notifications) for separate data access, business rules and delivery responsibilities. A passing test count alone does not establish maintainability.

## Evidence and scope

[TC-01–08](FR2-FR3-manual-tests.md) distinguishes the recorded manual observations from the isolated automated replay. [TC-05 rebooking](evidence/TC-05-2b.png) shows the occupied slot hidden. The older decision table's pending note predates this replay. Browser and load evidence are separate from Jest.

[Local regression log](evidence/M3-regression.txt) covers the 13 known backend suites on 21 December 2026. ChatGPT assembled the isolated environment and assisted with execution, mapping and workflow configuration. Repeat after further merges.
