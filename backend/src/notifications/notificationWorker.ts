import type { bookingEvents } from "../bookings/bookingEvents";
import type { BookingChanged } from "../bookings/types";

/** In-process FIFO worker. Delivery failures are logged and do not fail booking requests. */
export class BookingNotificationWorker {
    private readonly queue: BookingChanged[] = [];
    private readonly idleWaiters: Array<() => void> = [];
    private running = false;
    private started = false;

    constructor(
        private readonly events: Pick<typeof bookingEvents, "on" | "off">,
        private readonly deliver: (change: BookingChanged) => Promise<void>,
        private readonly enabled: () => boolean,
        private readonly reportError: (error: unknown) => void =
            (error) => console.error("Booking email delivery failed", error)
    ) {}

    private isEnabled(): boolean {
        try { return this.enabled(); } catch { return false; }
    }

    private readonly enqueue = (change: BookingChanged): void => {
        if (!this.isEnabled()) return;
        this.queue.push(change);
        if (!this.running) {
            this.running = true;
            setImmediate(() => { void this.processQueue(); });
        }
    };

    private async processQueue(): Promise<void> {
        while (this.queue.length) {
            const change = this.queue.shift()!;
            if (!this.isEnabled()) continue;
            try {
                await this.deliver(change);
            } catch (error) {
                // A faulty logger must not stop subsequent deliveries either.
                try { this.reportError(error); } catch { /* Continue the queue. */ }
            }
        }
        this.running = false;
        this.idleWaiters.splice(0).forEach((resolve) => resolve());
    }

    start(): void {
        if (this.started) return;
        this.events.on("bookingChanged", this.enqueue);
        this.started = true;
    }

    whenIdle(): Promise<void> {
        return this.running ? new Promise((resolve) => this.idleWaiters.push(resolve)) : Promise.resolve();
    }

    stop(): Promise<void> {
        this.events.off("bookingChanged", this.enqueue);
        this.started = false;
        return this.whenIdle();
    }
}
