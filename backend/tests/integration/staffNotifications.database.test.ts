/** FR5/NFR4, US02–04: real PostgreSQL and HTTP, with only external SMTP stubbed. */
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setImmediate as nextTurn } from "node:timers/promises";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import request from "supertest";
import app from "../../src/app";
import pool from "../../src/config/database";
import { bookingEvents } from "../../src/bookings/bookingEvents";
import type { BookingChanged } from "../../src/bookings/types";
import { createBookingNotificationWorker } from "../../src/notifications";

jest.mock("../../src/config/database", () => {
    const { randomUUID } = jest.requireActual<typeof import("node:crypto")>("node:crypto");
    const { Pool } = jest.requireActual<typeof import("pg")>("pg");
    const schema = `staff_notification_test_${randomUUID().replace(/-/g, "")}`;
    return {
        __esModule: true,
        default: new Pool({
            connectionString: process.env.QUICKBOOK_STAFF_TEST_DATABASE_URL,
            options: `-c search_path=${schema}`,
            connectionTimeoutMillis: 2500
        })
    };
});
jest.mock("nodemailer", () => ({ __esModule: true, default: { createTransport: jest.fn() } }));

const describeDatabase = process.env.QUICKBOOK_STAFF_TEST_DATABASE_URL ? describe : describe.skip;
const bearer = (id: number, role: "CUSTOMER" | "STAFF") => jwt.sign({
    sub: id, name: "Test", email: `user${id}@example.test`, role
}, process.env.JWT_SECRET!);

describeDatabase("FR5/NFR4 real database booking notification flow", () => {
    const originalEnv = process.env;
    const sendMail = jest.fn();
    let schema: string | undefined;
    let worker: ReturnType<typeof createBookingNotificationWorker>;

    beforeAll(async () => {
        const { rows } = await pool.query<{ schema: string }>("SELECT current_setting('search_path') AS schema");
        const candidate = rows[0].schema;
        if (!/^staff_notification_test_[a-f0-9]{32}$/.test(candidate)) {
            throw new Error("A generated isolated schema is required");
        }
        await pool.query(`CREATE SCHEMA "${candidate}"`);
        schema = candidate;
        await pool.query(await readFile(resolve(__dirname, "../../database/schema.sql"), "utf8"));
    });

    beforeEach(async () => {
        const { rows } = await pool.query<{ schema: string }>("SELECT current_schema() AS schema");
        if (!schema || rows[0].schema !== schema) throw new Error("Refusing to reset outside test schema");
        await pool.query(`
            TRUNCATE bookings, availability_slots, services, users RESTART IDENTITY;
            INSERT INTO users (name, email, password_hash, role) VALUES
                ('Customer', 'customer@example.test', 'unused', 'CUSTOMER'),
                ('Staff A', 'staff-a@example.test', 'unused', 'STAFF'),
                ('Staff B', 'staff-b@example.test', 'unused', 'STAFF');
            INSERT INTO services (name, description, duration_minutes, price, is_active)
                VALUES ('Haircut', 'Haircut', 30, 20, TRUE);
        `);
        process.env = { ...originalEnv, BOOKING_EMAIL_NOTIFICATIONS_ENABLED: "true",
            SMTP_HOST: "smtp.example.test", SMTP_PORT: "587", SMTP_FROM: "sender@example.test",
            SMTP_USER: "", SMTP_PASSWORD: "" };
        sendMail.mockReset().mockResolvedValue({ messageId: "test" });
        jest.mocked(nodemailer.createTransport).mockReturnValue({ sendMail } as never);
        worker = createBookingNotificationWorker(pool);
        worker.start();
    });

    async function drain() {
        await nextTurn(); // publishBookingChanged dispatches asynchronously.
        await worker.whenIdle();
    }

    afterEach(async () => {
        try {
            if (worker) {
                await drain();
                await worker.stop();
            }
        } finally {
            process.env = originalEnv;
            jest.restoreAllMocks();
        }
    });
    afterAll(async () => {
        try { if (schema) await pool.query(`DROP SCHEMA "${schema}" CASCADE`); }
        finally { await pool.end(); }
    });

    async function reserve() {
        const start = new Date(Date.now() + 86400000);
        const end = new Date(start.getTime() + 30 * 60000);
        const slot = await request(app).post("/api/staff/slots")
            .auth(bearer(2, "STAFF"), { type: "bearer" })
            .send({ serviceId: 1, startTime: start.toISOString(), endTime: end.toISOString() }).expect(201);
        const created = await request(app).post("/api/bookings")
            .auth(bearer(1, "CUSTOMER"), { type: "bearer" })
            .send({ serviceId: 1, slotId: slot.body.slot.id }).expect(201);
        return created.body.booking.id as number;
    }

    function update(id: number, status: "CONFIRMED" | "COMPLETED", staffId = 2) {
        return request(app).patch(`/api/staff/bookings/${id}/status`)
            .auth(bearer(staffId, "STAFF"), { type: "bearer" }).send({ status });
    }

    it("M3-NOTIFY-01: an SMTP failure leaves the booking committed; assigned staff can update it", async () => {
        const failure = new Error("Simulated SMTP outage");
        sendMail.mockRejectedValueOnce(failure);
        const logger = jest.spyOn(console, "error").mockImplementation(() => {});
        const id = await reserve();
        await drain();
        expect(sendMail).toHaveBeenCalledTimes(1);
        expect(logger).toHaveBeenCalledWith("Booking email delivery failed", failure);
        expect((await pool.query("SELECT status FROM bookings WHERE id = $1", [id])).rows)
            .toEqual([{ status: "PENDING" }]);
        const assigned = await request(app).get("/api/staff/bookings")
            .auth(bearer(2, "STAFF"), { type: "bearer" }).expect(200);
        expect(assigned.body.bookings).toEqual([expect.objectContaining({ id, status: "PENDING", customerId: 1 })]);
        const other = await request(app).get("/api/staff/bookings")
            .auth(bearer(3, "STAFF"), { type: "bearer" }).expect(200);
        expect(other.body.bookings).toEqual([]);
        await update(id, "CONFIRMED", 3).expect(403);
        await update(id, "COMPLETED").expect(409);
        await drain();
        expect(sendMail).toHaveBeenCalledTimes(1);

        await update(id, "CONFIRMED").expect(200);
        await update(id, "COMPLETED").expect(200);
        await drain();
        expect(sendMail.mock.calls.map(([mail]) => mail.subject)).toEqual([
            `QuickBook booking #${id}: PENDING`,
            `QuickBook booking #${id}: CONFIRMED`,
            `QuickBook booking #${id}: COMPLETED`
        ]);
        expect(sendMail.mock.calls.every(([mail]) => mail.to === "customer@example.test")).toBe(true);
        expect((await pool.query("SELECT status FROM bookings WHERE id = $1", [id])).rows)
            .toEqual([{ status: "COMPLETED" }]);
    });

    it.each(["off", undefined, "unknown"])("M3-NOTIFY-02: flag %s suppresses mail, not booking or staff actions", async flag => {
        if (flag === undefined) delete process.env.BOOKING_EMAIL_NOTIFICATIONS_ENABLED;
        else process.env.BOOKING_EMAIL_NOTIFICATIONS_ENABLED = flag;
        const id = await reserve();
        await update(id, "CONFIRMED").expect(200);
        await drain();
        expect(nodemailer.createTransport).not.toHaveBeenCalled();
        expect(sendMail).not.toHaveBeenCalled();
        expect((await pool.query("SELECT status FROM bookings WHERE id = $1", [id])).rows)
            .toEqual([{ status: "CONFIRMED" }]);
    });

    it("M3-NOTIFY-03: ON delivery is deduplicated and never blocks the HTTP response", async () => {
        let finish!: () => void;
        const pending = new Promise<void>(resolve => { finish = resolve; });
        sendMail.mockReturnValueOnce(pending);
        const changes: BookingChanged[] = [];
        const observe = (change: BookingChanged) => { changes.push(change); };
        bookingEvents.on("bookingChanged", observe);
        try {
            const id = await reserve(); // SMTP is still unresolved, but POST must return 201.
            await nextTurn();
            expect(changes).toHaveLength(1);
            expect(changes[0].booking.id).toBe(id);
            bookingEvents.emit("bookingChanged", changes[0]);
            finish();
            await drain();
            expect(sendMail).toHaveBeenCalledTimes(1);
            expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
                to: "customer@example.test", subject: `QuickBook booking #${id}: PENDING`
            }));
        } finally {
            finish();
            bookingEvents.off("bookingChanged", observe);
        }
    });
});
