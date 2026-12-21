import { EventEmitter } from "node:events";
import nodemailer from "nodemailer";
import { bookingEmailsEnabled } from "../../src/notifications/featureFlag";
import { BookingNotificationWorker } from "../../src/notifications/notificationWorker";
import { BookingEmailService, NotificationRepository } from "../../src/notifications/notificationService";
import { SmtpEmailSender } from "../../src/notifications/emailSender";
import type { BookingChanged } from "../../src/bookings/types";
import type { Pool } from "pg";

jest.mock("nodemailer", () => ({ __esModule: true, default: { createTransport: jest.fn() } }));

const change: BookingChanged = { customerId: 7, booking: { id: 9, serviceId: 1, slotId: 8,
    serviceName: "Haircut", status: "PENDING", startTime: new Date("2099-01-01T10:00:00Z"),
    endTime: new Date("2099-01-01T10:30:00Z"), createdAt: new Date() } };

describe("booking email feature flag", () => {
    it.each([undefined, "", "false", "OFF", "0", "invalid"])("defaults %s to OFF", (value) => {
        expect(bookingEmailsEnabled(() => value)).toBe(false);
    });
    it.each(["true", "ON", "1", " True "])("accepts explicit ON value %s", (value) => {
        expect(bookingEmailsEnabled(() => value)).toBe(true);
    });
    it("fails closed if the flag cannot be read", () => {
        expect(bookingEmailsEnabled(() => { throw new Error("Unavailable"); })).toBe(false);
    });
});

describe("asynchronous notification worker", () => {
    const make = (enabled = () => true) => {
        const events = new EventEmitter<{ bookingChanged: [BookingChanged]; error: [Error] }>();
        const deliver = jest.fn<Promise<void>, [BookingChanged]>().mockResolvedValue();
        const report = jest.fn();
        const worker = new BookingNotificationWorker(events, deliver, enabled, report);
        worker.start();
        return { events, deliver, report, worker };
    };
    it("queues delivery off the event handler and starts only once", async () => {
        const { events, deliver, worker } = make();
        worker.start();
        expect(events.listenerCount("bookingChanged")).toBe(1);
        events.emit("bookingChanged", change);
        expect(deliver).not.toHaveBeenCalled();
        await worker.whenIdle();
        expect(deliver).toHaveBeenCalledWith(change);
        await worker.stop();
        expect(events.listenerCount("bookingChanged")).toBe(0);
        events.emit("bookingChanged", change);
        expect(deliver).toHaveBeenCalledTimes(1);
    });
    it("skips all work while the flag is OFF", async () => {
        const { events, deliver, worker } = make(() => false);
        events.emit("bookingChanged", change);
        await worker.stop();
        expect(deliver).not.toHaveBeenCalled();
    });
    it("skips queued messages if the flag becomes unavailable or OFF", async () => {
        let enabled = true;
        const { events, deliver, worker } = make(() => enabled);
        events.emit("bookingChanged", change);
        enabled = false;
        await worker.stop();
        expect(deliver).not.toHaveBeenCalled();
        const unavailable = make(() => { throw new Error("Flag unavailable"); });
        unavailable.events.emit("bookingChanged", change);
        await unavailable.worker.stop();
        expect(unavailable.deliver).not.toHaveBeenCalled();
    });
    it("processes FIFO, drains on stop and continues after delivery or logging errors", async () => {
        const { events, deliver, report, worker } = make();
        const error = new Error("SMTP unavailable");
        deliver.mockRejectedValueOnce(error);
        report.mockImplementation(() => { throw new Error("Logger failed"); });
        const second = { ...change, booking: { ...change.booking, status: "CONFIRMED" as const } };
        events.emit("bookingChanged", change);
        events.emit("bookingChanged", second);
        await worker.stop();
        expect(deliver.mock.calls).toEqual([[change], [second]]);
        expect(report).toHaveBeenCalledWith(error);
    });
    it("does not process a later email until the current delivery finishes", async () => {
        const { events, deliver, worker } = make();
        let finish!: () => void;
        const blocked = new Promise<void>((resolve) => { finish = resolve; });
        deliver.mockReturnValueOnce(blocked);
        events.emit("bookingChanged", change);
        events.emit("bookingChanged", change);
        await new Promise<void>((resolve) => setImmediate(resolve));
        expect(deliver).toHaveBeenCalledTimes(1);
        finish();
        await worker.stop();
        expect(deliver).toHaveBeenCalledTimes(2);
    });
});

describe("booking email service", () => {
    const recipients = { findCustomer: jest.fn() };
    const sender = { send: jest.fn() };
    beforeEach(() => {
        jest.clearAllMocks();
        recipients.findCustomer.mockResolvedValue({ name: "Customer", email: "customer@example.test" });
        sender.send.mockResolvedValue(undefined);
    });
    it.each(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"] as const)("emails the customer for %s", async (status) => {
        await new BookingEmailService(recipients, sender, () => true)
            .deliver({ ...change, booking: { ...change.booking, status } });
        expect(recipients.findCustomer).toHaveBeenCalledWith(7);
        expect(sender.send).toHaveBeenCalledWith({ to: "customer@example.test",
            subject: `QuickBook booking #9: ${status}`,
            text: expect.stringContaining(`is now ${status}`) });
        expect(sender.send.mock.calls[0][0].text).toContain("Europe/Berlin");
    });
    it("coalesces concurrent and replayed copies while allowing new statuses and bookings", async () => {
        const service = new BookingEmailService(recipients, sender, () => true);
        await Promise.all([service.deliver(change), service.deliver(structuredClone(change))]);
        await service.deliver(change);
        expect(sender.send).toHaveBeenCalledTimes(1);
        await service.deliver({ ...change, booking: { ...change.booking, status: "CONFIRMED" } });
        await service.deliver({ ...change, booking: { ...change.booking, id: 10 } });
        expect(sender.send).toHaveBeenCalledTimes(3);
    });

    it("allows explicit replay after failed delivery", async () => {
        const service = new BookingEmailService(recipients, sender, () => true);
        sender.send.mockRejectedValueOnce(new Error("offline"));
        await expect(service.deliver(change)).rejects.toThrow("offline");
        await service.deliver(change);
        await service.deliver(change);
        expect(sender.send).toHaveBeenCalledTimes(2);
    });

    it("does not mark a suppressed message as sent", async () => {
        let enabled = false;
        const service = new BookingEmailService(recipients, sender, () => enabled);
        await service.deliver(change);
        enabled = true;
        await service.deliver(change);
        expect(sender.send).toHaveBeenCalledTimes(1);
    });

    it("performs no lookup or send while OFF", async () => {
        await new BookingEmailService(recipients, sender, () => false).deliver(change);
        expect(recipients.findCustomer).not.toHaveBeenCalled();
        expect(sender.send).not.toHaveBeenCalled();
    });
    it("M3-FLAG-01: an unavailable flag reader suppresses delivery without an error", async () => {
        const enabled = jest.fn().mockImplementationOnce(() => { throw new Error("Unreadable flag"); })
            .mockReturnValue(true);
        const service = new BookingEmailService(recipients, sender, enabled);

        await expect(service.deliver(change)).resolves.toBeUndefined();
        expect(recipients.findCustomer).not.toHaveBeenCalled();
        expect(sender.send).not.toHaveBeenCalled();

        // Suppression is not successful delivery: an explicit replay can still send.
        await service.deliver(change);
        expect(sender.send).toHaveBeenCalledTimes(1);
    });
    it("M3-FLAG-02: an unreadable flag after recipient lookup also fails closed", async () => {
        const enabled = jest.fn().mockReturnValueOnce(true)
            .mockImplementationOnce(() => { throw new Error("Unreadable flag"); });
        const service = new BookingEmailService(recipients, sender, enabled);

        await expect(service.deliver(change)).resolves.toBeUndefined();
        expect(recipients.findCustomer).toHaveBeenCalledWith(change.customerId);
        expect(sender.send).not.toHaveBeenCalled();
    });

    it("rechecks the flag after the recipient lookup", async () => {
        const enabled = jest.fn().mockReturnValueOnce(true).mockReturnValue(false);
        await new BookingEmailService(recipients, sender, enabled).deliver(change);
        expect(sender.send).not.toHaveBeenCalled();
    });
    it("skips deleted recipients", async () => {
        recipients.findCustomer.mockResolvedValue(null);
        await new BookingEmailService(recipients, sender, () => true).deliver(change);
        expect(sender.send).not.toHaveBeenCalled();
    });
    it("looks up only the intended customer through parameterized SQL", async () => {
        const query = jest.fn().mockResolvedValue({ rows: [{ name: "Customer", email: "customer@example.test" }] });
        const repository = new NotificationRepository({ query } as unknown as Pool);
        expect(await repository.findCustomer(7)).toEqual({ name: "Customer", email: "customer@example.test" });
        expect(query).toHaveBeenCalledWith(expect.stringContaining("role = 'CUSTOMER'"), [7]);
        query.mockResolvedValue({ rows: [] });
        expect(await repository.findCustomer(7)).toBeNull();
    });
});

describe("Nodemailer SMTP adapter", () => {
    const sendMail = jest.fn().mockResolvedValue({ messageId: "test" });
    const email = { to: "customer@example.test", subject: "Booking", text: "Confirmed" };
    beforeEach(() => {
        jest.clearAllMocks();
        jest.mocked(nodemailer.createTransport).mockReturnValue({ sendMail } as never);
    });
    it("creates a reusable configured transport and sends the email", async () => {
        const sender = new SmtpEmailSender({ SMTP_HOST: "localhost", SMTP_FROM: "bookings@example.test",
            SMTP_PORT: "465", SMTP_SECURE: "true", SMTP_USER: "test", SMTP_PASSWORD: "test-only" });
        await sender.send(email);
        await sender.send(email);
        expect(nodemailer.createTransport).toHaveBeenCalledTimes(1);
        expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({
            host: "localhost", port: 465, secure: true, auth: { user: "test", pass: "test-only" }
        }));
        expect(sendMail).toHaveBeenCalledWith({ ...email, from: "bookings@example.test" });
    });
    it.each([{}, { SMTP_HOST: "localhost" }, { SMTP_HOST: "localhost", SMTP_FROM: "test@example.test", SMTP_PORT: "bad" },
        { SMTP_HOST: "localhost", SMTP_FROM: "test@example.test", SMTP_USER: "unpaired" }])(
        "rejects incomplete or invalid SMTP settings %j", async (env) => {
            await expect(new SmtpEmailSender(env).send(email)).rejects.toThrow("Configure SMTP");
            expect(nodemailer.createTransport).not.toHaveBeenCalled();
        });
});
