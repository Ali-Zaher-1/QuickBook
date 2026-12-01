import type { Pool } from "pg";
import type { BookingChanged } from "../bookings/types";

export interface CustomerRecipient { name: string; email: string }
export interface RecipientStore { findCustomer(id: number): Promise<CustomerRecipient | null> }
export interface BookingEmail { to: string; subject: string; text: string }
export interface EmailSender { send(email: BookingEmail): Promise<void> }

export class NotificationRepository implements RecipientStore {
    constructor(private readonly pool: Pool) {}
    async findCustomer(id: number): Promise<CustomerRecipient | null> {
        const { rows } = await this.pool.query<CustomerRecipient>(
            "SELECT name, email FROM users WHERE id = $1 AND role = 'CUSTOMER'", [id]);
        return rows[0] ?? null;
    }
}

export class BookingEmailService {
    constructor(private readonly recipients: RecipientStore, private readonly sender: EmailSender,
        private readonly enabled: () => boolean) {}

    async deliver({ customerId, booking }: BookingChanged): Promise<void> {
        if (!this.enabled()) return;
        const customer = await this.recipients.findCustomer(customerId);
        // Check again after I/O: turning the flag off also suppresses queued messages.
        if (!customer || !this.enabled()) return;
        const appointment = new Intl.DateTimeFormat("en-GB", {
            dateStyle: "full", timeStyle: "short", timeZone: "Europe/Berlin"
        }).format(booking.startTime);
        await this.sender.send({
            to: customer.email,
            subject: `QuickBook booking #${booking.id}: ${booking.status}`,
            text: `Hello ${customer.name},\n\nYour ${booking.serviceName} booking #${booking.id} is now ${booking.status}.\n` +
                `Appointment: ${appointment} (Europe/Berlin).\n\nQuickBook`
        });
    }
}
