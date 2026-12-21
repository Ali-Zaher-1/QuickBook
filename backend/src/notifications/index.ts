import type { Pool } from "pg";
import { bookingEvents } from "../bookings/bookingEvents";
import { bookingEmailsEnabled } from "./featureFlag";
import { SmtpEmailSender } from "./emailSender";
import { BookingEmailService, NotificationRepository } from "./notificationService";
import { BookingNotificationWorker } from "./notificationWorker";

export function createBookingNotificationWorker(pool: Pool): BookingNotificationWorker {
    const emails = new BookingEmailService(new NotificationRepository(pool), new SmtpEmailSender(), bookingEmailsEnabled);
    return new BookingNotificationWorker(bookingEvents, (change) => emails.deliver(change), bookingEmailsEnabled);
}
