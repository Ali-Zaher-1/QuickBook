# QuickBook notification design

**US02** reserve an appointment · **US03** cancel a booking · **US04** manage assigned bookings  
**FR4 / FR5** booking changes · **NFR4** maintainability

A staff member confirms a haircut. The booking is saved, then the staff service publishes a change. Observer determines who hears about the change. Adapter translates QuickBook's email request into a Nodemailer call.

## Observer · behavioral pattern

**Problem.** Customer reservations and staff updates can both trigger notifications. Calling the email client inside each operation would repeat delivery logic and make the request wait for SMTP.

**Implementation.** [BookingService](../backend/src/bookings/bookingService.ts) publishes after creation or successful cancellation. [StaffService](../backend/src/staff/staffService.ts) publishes after a successful status update. Both receive the same publisher from [app.ts](../backend/src/app.ts).

| Participant | Responsibility |
|---|---|
| [bookingEvents](../backend/src/bookings/bookingEvents.ts) | The observable event source emits `bookingChanged` with the customer ID and booking. The publisher schedules emission with `setImmediate`. |
| [BookingNotificationWorker](../backend/src/notifications/notificationWorker.ts) | The observer subscribes with `on` when started and unsubscribes with `off` when stopped. Its queue processes enabled changes in arrival order. |
| [Server startup and shutdown](../backend/src/server.ts) | Starts one worker and waits for queued work during graceful shutdown. |

**Why it fits.** A second listener can observe updates without changing booking logic. Turning email off leaves publication intact. Scheduling and the queue provide asynchronous behavior. Subscription and removal are what make this Observer.

**Trade-off.** Dispatch and the queue live in memory. An abrupt exit can lose pending email. The email service coalesces concurrent copies and remembers the last 10,000 successful customer/booking/status combinations. Restarts, eviction or multiple processes can allow duplicates. The worker logs delivery failures and continues without retrying or undoing the booking. Starting the same worker twice avoids duplicate subscriptions.

## Adapter · structural pattern

**Problem.** QuickBook supplies a recipient, subject and message. Nodemailer expects a configured transport and a sender address.

| Participant | Implementation |
|---|---|
| Client | [BookingEmailService](../backend/src/notifications/notificationService.ts) finds the recipient and formats the booking message in Berlin time. |
| Target interface | `EmailSender.send(BookingEmail)` accepts `to`, `subject` and `text`. |
| Adapter | [SmtpEmailSender](../backend/src/notifications/emailSender.ts) validates configuration, creates and reuses a transport, adds `from` and calls `sendMail`. |
| Adaptee | Nodemailer's transport performs SMTP delivery. |

**Why it fits.** [The notification factory](../backend/src/notifications/index.ts) supplies the adapter to the service. A different provider can implement the same interface while message formatting and booking rules stay unchanged. Tests can substitute a sender without a network connection.

**Trade-off.** Transport creation is deferred until the first send. This allows email to remain off without SMTP credentials, but a configuration error can surface only when delivery is attempted. The adapter exposes no provider-specific delivery receipts.

## Verification

Run from `backend` after `npm ci`, with `RUN_DB_TESTS` unset.

```bash
npm test -- --runTestsByPath tests/unit/notifications.test.ts tests/integration/notificationPatterns.test.ts
```

| Evidence | Expected observation |
|---|---|
| [DP-01](../backend/tests/integration/notificationPatterns.test.ts) · US04 | A confirmed change reaches the mocked transport once with the correct sender, recipient and booking details. After unsubscribe, another publication causes no new lookup or send. |
| [DP-02](../backend/tests/integration/notificationPatterns.test.ts) · shared by US02–04 | With email off, an independent listener still sees the event. The email worker skips recipient lookup and transport creation. |
| [Unit tests](../backend/tests/unit/notifications.test.ts) | Verify flag defaults, queue ordering, shutdown, failure handling, message formatting, transport reuse and configuration validation. |
| [Booking integration tests](../backend/tests/integration/bookings.test.ts) · US02–03 | With the disposable booking database configured, check that committed changes trigger publication. |

DP-01 and DP-02 use the production event source, worker factory, service and adapter. The database client and Nodemailer are test doubles. These checks do not establish live inbox delivery. See the [backend regression log](evidence/M3-patterns-regression.txt).
