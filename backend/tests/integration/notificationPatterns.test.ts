/** US02–04: exercise the production event subscription and email adapter together. */
import { setImmediate as nextTurn } from "node:timers/promises";
import nodemailer from "nodemailer";
import type { Pool } from "pg";
import { bookingEvents, publishBookingChanged } from "../../src/bookings/bookingEvents";
import type { BookingChanged } from "../../src/bookings/types";
import { createBookingNotificationWorker } from "../../src/notifications";

jest.mock("nodemailer", () => ({ __esModule: true, default: { createTransport: jest.fn() } }));

const change: BookingChanged = {
    customerId: 7,
    booking: {
        id: 12, serviceId: 3, slotId: 9, serviceName: "Haircut", status: "CONFIRMED",
        startTime: new Date("2027-01-15T11:30:00Z"),
        endTime: new Date("2027-01-15T12:00:00Z"),
        createdAt: new Date("2026-12-21T12:00:00Z")
    }
};

describe("booking notification integration", () => {
    const originalEnv = process.env;
    const query = jest.fn();
    const sendMail = jest.fn();
    let worker: ReturnType<typeof createBookingNotificationWorker>;

    beforeEach(() => {
        jest.clearAllMocks();
        process.env = { ...originalEnv,
            SMTP_HOST: "smtp.example.test", SMTP_PORT: "587", SMTP_FROM: "sender@example.test",
            SMTP_USER: "", SMTP_PASSWORD: "", BOOKING_EMAIL_NOTIFICATIONS_ENABLED: "true"
        };
        worker = createBookingNotificationWorker({ query } as unknown as Pool);
        query.mockResolvedValue({ rows: [{ name: "Test", email: "customer@example.test" }] });
        jest.mocked(nodemailer.createTransport).mockReturnValue({ sendMail } as never);
        worker.start();
    });

    afterEach(async () => {
        await worker.stop();
        process.env = originalEnv;
    });

    async function publishAndDrain() {
        publishBookingChanged(change);
        // Dispatch is deferred. Wait for the worker to see the event before checking its queue.
        await nextTurn();
        await worker.whenIdle();
    }

    it("DP-01: forwards one event to SMTP and detaches the worker on stop", async () => {
        await publishAndDrain();
        expect(query).toHaveBeenCalledWith(expect.any(String), [7]);
        expect(sendMail).toHaveBeenCalledTimes(1);
        expect(sendMail).toHaveBeenCalledWith({
            from: "sender@example.test", to: "customer@example.test",
            subject: "QuickBook booking #12: CONFIRMED",
            text: expect.stringContaining("Haircut booking #12")
        });

        await worker.stop();
        await publishAndDrain();
        expect(query).toHaveBeenCalledTimes(1);
        expect(sendMail).toHaveBeenCalledTimes(1);
    });

    it("DP-02: disabling email leaves other event observers active", async () => {
        process.env.BOOKING_EMAIL_NOTIFICATIONS_ENABLED = "off";
        const observe = jest.fn();
        bookingEvents.on("bookingChanged", observe);
        try {
            await publishAndDrain();
            expect(observe).toHaveBeenCalledWith(change);
            expect(query).not.toHaveBeenCalled();
            expect(nodemailer.createTransport).not.toHaveBeenCalled();
        } finally {
            bookingEvents.off("bookingChanged", observe);
        }
    });
});
