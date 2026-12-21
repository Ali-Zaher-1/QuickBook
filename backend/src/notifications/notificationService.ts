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

    // A booking never enters the same status twice. Keep only successful sends.
    private readonly sent = new Set<string>();
    private readonly pending = new Map<string, Promise<void>>();

    async deliver(change: BookingChanged): Promise<void> {
        const key = [change.customerId, change.booking.id, change.booking.status].join(":");
        if (this.sent.has(key)) return;
        const existing = this.pending.get(key);
        if (existing) return existing;

        const delivery = this.sendOnce(change, key);
        this.pending.set(key, delivery);
        try {
            await delivery;
        } finally {
            this.pending.delete(key);
        }
    }

    private isEnabled(): boolean {
        try { return this.enabled(); } catch { return false; }
    }

    private async sendOnce({ customerId, booking }: BookingChanged, key: string): Promise<void> {
        if (!this.isEnabled()) return;
        const customer = await this.recipients.findCustomer(customerId);
        // Check again after I/O: turning the flag off also suppresses queued messages.
        if (!customer || !this.isEnabled()) return;
        const appointment = new Intl.DateTimeFormat("en-GB", {
            dateStyle: "full", timeStyle: "short", timeZone: "Europe/Berlin"
        }).format(booking.startTime);
        await this.sender.send({
            to: customer.email,
            subject: `QuickBook booking #${booking.id}: ${booking.status}`,
            text: `Hello ${customer.name},\n\nYour ${booking.serviceName} booking #${booking.id} is now ${booking.status}.\n` +
                `Appointment: ${appointment} (Europe/Berlin).\n\nQuickBook`
        });
        this.sent.add(key);
        if (this.sent.size > 10000) {
            const oldest = this.sent.values().next();
            if (!oldest.done) this.sent.delete(oldest.value);
        }
    }
}
