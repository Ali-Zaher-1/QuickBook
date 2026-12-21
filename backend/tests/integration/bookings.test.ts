import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setImmediate } from "node:timers/promises";
import { AuthRepository } from "../../src/auth/authRepository";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app";
import { bookingEvents } from "../../src/bookings/bookingEvents";
import type { BookingStatus } from "../../src/bookings/bookingStatus";
import pool from "../../src/config/database";
import bcrypt from "bcryptjs";

jest.mock("../../src/config/database", () => {
    const { randomUUID } = jest.requireActual<typeof import("node:crypto")>("node:crypto");
    const { Pool } = jest.requireActual<typeof import("pg")>("pg");
    const schema = `bookings_test_${randomUUID().replace(/-/g, "")}`;
    return {
        __esModule: true,
        default: new Pool({
            connectionString: process.env.QUICKBOOK_BOOKINGS_TEST_DATABASE_URL,
            options: `-c search_path=${schema}`,
            connectionTimeoutMillis: 2500
        })
    };
});

const customer = 1;
const otherCustomer = 2;
const staff = 3;
const selection = { serviceId: 1, slotId: 1 };

function token(id: number, role: "CUSTOMER" | "STAFF" | "ADMIN" = "CUSTOMER"): string {
    return jwt.sign({ sub: id, name: "Test User", email: `user${id}@quickbook.test`, role }, process.env.JWT_SECRET!);
}

function book(id = customer, body: unknown = selection) {
    return request(app).post("/api/bookings").auth(token(id), { type: "bearer" }).send(JSON.stringify(body))
        .set("Content-Type", "application/json");
}

function cancel(bookingId: number | string, id = customer) {
    return request(app).patch(`/api/bookings/${bookingId}/cancel`).auth(token(id), { type: "bearer" });
}

async function seedBooking(status: BookingStatus): Promise<number> {
    const { rows } = await pool.query<{ id: number }>(
        "INSERT INTO bookings (customer_id, slot_id, status) VALUES ($1, $2, $3) RETURNING id",
        [customer, selection.slotId, status]
    );
    return rows[0].id;
}

describe("Booking access and validation", () => {
    beforeEach(() => {
        jest.spyOn(AuthRepository.prototype, "findById").mockImplementation(async id => ({
            id, name: "Test User", email: `user${id}@quickbook.test`,
            role: id === staff ? "STAFF" : id === 4 ? "ADMIN" : "CUSTOMER"
        }));
    });
    afterEach(() => jest.restoreAllMocks());

    it("requires authentication", async () => {
        const response = await request(app).get("/api/bookings/me").expect(401);
        expect(response.body.error.code).toBe("UNAUTHENTICATED");
    });

    it.each(["STAFF", "ADMIN"] as const)("denies %s access to customer booking routes", async (role) => {
        const auth = { type: "bearer" } as const;
        const bearer = token(role === "ADMIN" ? 4 : staff, role);
        await request(app).post("/api/bookings").auth(bearer, auth).send(selection).expect(403);
        await request(app).get("/api/bookings/me").auth(bearer, auth).expect(403);
        await request(app).patch("/api/bookings/1/cancel").auth(bearer, auth).expect(403);
    });

    it.each([
        { serviceId: 1 },
        { serviceId: 1, slotId: 0 },
        { serviceId: "1", slotId: 1 },
        { serviceId: 1, slotId: 2147483648 },
        { ...selection, customerId: otherCustomer }
    ])("rejects invalid booking input %j", async (body) => {
        const response = await book(customer, body).expect(400);
        expect(response.body.error.code).toBe("INVALID_REQUEST");
    });

    it.each(["1.5", "0", "2147483648"])("rejects invalid booking ID %s", async (id) => {
        const response = await cancel(id).expect(400);
        expect(response.body.error.code).toBe("INVALID_REQUEST");
    });
});

const describePostgres = process.env.QUICKBOOK_BOOKINGS_TEST_DATABASE_URL ? describe : describe.skip;

describePostgres("FR4 and NFR2 against PostgreSQL", () => {
    let schema: string | undefined;

    beforeAll(async () => {
        const { rows } = await pool.query<{ schema: string }>("SELECT current_setting('search_path') AS schema");
        const testSchema = rows[0].schema;
        if (!/^bookings_test_[a-f0-9]{32}$/.test(testSchema)) {
            throw new Error("Booking tests require a generated isolated schema");
        }
        await pool.query(`CREATE SCHEMA "${testSchema}"`);
        schema = testSchema;
        await pool.query(await readFile(resolve(__dirname, "../../database/schema.sql"), "utf8"));

    });

    beforeEach(async () => {
        await pool.query(`
            TRUNCATE bookings, availability_slots, services, users RESTART IDENTITY;
            INSERT INTO users (name, email, password_hash, role) VALUES
                ('Customer One', 'one@quickbook.test', 'unused', 'CUSTOMER'),
                ('Customer Two', 'two@quickbook.test', 'unused', 'CUSTOMER'),
                ('Staff', 'staff@quickbook.test', 'unused', 'STAFF');
            INSERT INTO services (name, description, duration_minutes, price, is_active) VALUES
                ('Haircut', 'Haircut', 30, 20, TRUE),
                ('Beard Trim', 'Beard Trim', 15, 10, TRUE),
                ('Inactive', 'Inactive', 30, 20, FALSE);
            INSERT INTO availability_slots (service_id, staff_id, start_time, end_time) VALUES
                (1, 3, now() + interval '1 day', now() + interval '1 day 30 minutes'),
                (2, 3, now() + interval '2 days', now() + interval '2 days 15 minutes'),
                (3, 3, now() + interval '3 days', now() + interval '3 days 30 minutes'),
                (1, 3, now() - interval '1 day', now() - interval '23 hours 30 minutes');
        `);
    });

    it("enforces owner, assigned staff and current admin access on PostgreSQL", async () => {
        const id = await seedBooking("PENDING");
        const read = (userId: number) => request(app).get(`/api/bookings/${id}`)
            .auth(token(userId), { type: "bearer" });
        await request(app).get("/api/bookings/999999")
            .auth(token(customer), { type: "bearer" }).expect(404);
        await read(customer).expect(200);
        await read(otherCustomer).expect(403);
        await read(staff).expect(200);
        await pool.query("UPDATE users SET role = 'STAFF' WHERE id = $1", [otherCustomer]);
        await read(otherCustomer).expect(403);
        await pool.query("UPDATE users SET role = 'ADMIN' WHERE id = $1", [otherCustomer]);
        const adminToken = token(otherCustomer, "ADMIN");
        const list = () => request(app).get("/api/admin/bookings").auth(adminToken, { type: "bearer" });
        const response = await list().expect(200);
        expect(response.body.bookings[0]).toMatchObject({ id, customerId: customer, staffId: staff });
        const users = await request(app).get("/api/admin/users").auth(adminToken, { type: "bearer" }).expect(200);
        expect(users.body.users).toHaveLength(3);
        expect(users.text).not.toContain("password_hash");
        await pool.query("UPDATE users SET role = 'CUSTOMER' WHERE id = $1", [otherCustomer]);
        await list().expect(403);
        await pool.query("DELETE FROM users WHERE id = $1", [otherCustomer]);
        await list().expect(401);
    });

    afterAll(async () => {
        try {
            if (schema) {
                await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
            }
        } finally {
            await pool.end();
        }
    });

    it("creates a PENDING booking and lists it only for its owner", async () => {
        const response = await book().expect(201);
        expect(response.body.booking).toMatchObject({
            id: expect.any(Number),
            ...selection,
            serviceName: "Haircut",
            startTime: expect.any(String),
            endTime: expect.any(String),
            createdAt: expect.any(String),
            status: "PENDING"
        });

        const mine = await request(app).get("/api/bookings/me").auth(token(customer), { type: "bearer" }).expect(200);
        expect(mine.body.bookings).toEqual([response.body.booking]);
        const theirs = await request(app).get("/api/bookings/me").auth(token(otherCustomer), { type: "bearer" }).expect(200);
        expect(theirs.body.bookings).toEqual([]);
    });

    it.each([
        ["missing", { serviceId: 1, slotId: 999 }],
        ["mismatched", { serviceId: 2, slotId: 1 }],
        ["inactive", { serviceId: 3, slotId: 3 }],
        ["past", { serviceId: 1, slotId: 4 }]
    ])("rejects a %s slot", async (_reason, body) => {
        const response = await book(customer, body).expect(409);
        expect(response.body.error.code).toBe("SLOT_UNAVAILABLE");
    });

    it("rejects an already-reserved slot", async () => {
        await seedBooking("CONFIRMED");
        const response = await book(otherCustomer).expect(409);
        expect(response.body.error.code).toBe("SLOT_UNAVAILABLE");
    });

    it("allows one of two concurrent customers to reserve the same slot", async () => {
        const results = await Promise.all([book(), book(otherCustomer)]);
        expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
        expect(results.find(({ status }) => status === 409)?.body.error.code).toBe("SLOT_UNAVAILABLE");
        const { rows } = await pool.query("SELECT id, customer_id, status FROM bookings WHERE slot_id = $1", [selection.slotId]);
        const winner = results[0].status === 201 ? customer : otherCustomer;
        expect(rows).toEqual([{ id: results.find(({ status }) => status === 201)?.body.booking.id, customer_id: winner, status: "PENDING" }]);
        await expect(seedBooking("PENDING")).rejects.toMatchObject({ code: "23505", constraint: "unique_reserved_slot" });
    });

    it.each(["PENDING", "CONFIRMED"] as const)("cancels a %s booking and frees its slot", async (status) => {
        const id = await seedBooking(status);
        const response = await cancel(id).expect(200);
        expect(response.body.booking).toMatchObject({ id, status: "CANCELLED" });
        await book(otherCustomer).expect(201);
    });

    it("rejects cancellation by a different customer", async () => {
        const id = await seedBooking("PENDING");
        const response = await cancel(id, otherCustomer).expect(403);
        expect(response.body.error.code).toBe("FORBIDDEN");
        await book(otherCustomer).expect(409);
    });

    it("returns 404 for a missing booking", async () => {
        const response = await cancel(999).expect(404);
        expect(response.body.error.code).toBe("BOOKING_NOT_FOUND");
    });

    it.each(["CANCELLED", "COMPLETED"] as const)("rejects cancellation of a %s booking", async (status) => {
        const id = await seedBooking(status);
        const response = await cancel(id).expect(409);
        expect(response.body.error.code).toBe("INVALID_BOOKING_STATUS");
        const { rows } = await pool.query("SELECT status FROM bookings WHERE id = $1", [id]);
        expect(rows).toEqual([{ status }]);
    });

    it("handles concurrent cancellations without applying the transition twice", async () => {
        const id = await seedBooking("PENDING");
        const outcomes = await Promise.all([cancel(id), cancel(id)]);
        expect(outcomes.map(({ status }) => status).sort()).toEqual([200, 409]);
    });

    it("publishes only committed booking changes for the notification worker", async () => {
        const listener = jest.fn();
        bookingEvents.on("bookingChanged", listener);
        try {
            const created = await book().expect(201);
            const id = created.body.booking.id as number;
            await book(otherCustomer).expect(409);
            await cancel(id, otherCustomer).expect(403);
            await cancel(id).expect(200);
            await cancel(id).expect(409);
            await setImmediate();
            expect(listener.mock.calls).toEqual([
                [{ customerId: customer, booking: expect.objectContaining({ id, status: "PENDING" }) }],
                [{ customerId: customer, booking: expect.objectContaining({ id, status: "CANCELLED" }) }]
            ]);
        } finally {
            bookingEvents.off("bookingChanged", listener);
        }
    });
    // E2E-CUSTOMER-01
// Requirements: FR1, FR2, FR3, FR4
// User stories: US01, US02, US03
// AI assistance: ChatGPT assisted in drafting this integration test.

it("E2E-CUSTOMER-01: books and cancels an appointment with correct availability changes", async () => {
    // Arrange: prepare valid credentials for the existing test customer.
    const email = "one@quickbook.test";
    const password = "integration-test-password";

    const passwordHash = await bcrypt.hash(password, 10);

    await pool.query(
        "UPDATE users SET password_hash = $1 WHERE id = $2",
        [passwordHash, customer]
    );

    // Determine the appointment date using the existing fixture
    // and the application's Europe/Berlin timezone.
    const { rows } = await pool.query<{
        appointment_date: string;
    }>(
        `
        SELECT TO_CHAR(
            start_time AT TIME ZONE 'Europe/Berlin',
            'YYYY-MM-DD'
        ) AS appointment_date
        FROM availability_slots
        WHERE id = $1
        `,
        [selection.slotId]
    );

    const date = rows[0].appointment_date;

    // 1. Authenticate through the real login endpoint.
    const login = await request(app)
        .post("/api/auth/login")
        .send({ email, password })
        .expect(200);

    expect(login.body.user).toMatchObject({
        id: customer,
        role: "CUSTOMER"
    });

    expect(login.body.token).toEqual(expect.any(String));

    const accessToken = login.body.token as string;

    // 2. Browse active services.
    const services = await request(app)
        .get("/api/services")
        .expect(200);

    expect(services.body.services).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                id: selection.serviceId,
                name: "Haircut"
            })
        ])
    );

    // 3. Check availability before booking.
    const availabilityPath =
        `/api/services/${selection.serviceId}/slots`;

    const beforeBooking = await request(app)
        .get(availabilityPath)
        .query({ date })
        .expect(200);

    expect(beforeBooking.body.slots).toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                id: selection.slotId,
                serviceId: selection.serviceId
            })
        ])
    );

    // 4. Create the booking using the real access token.
    const created = await request(app)
        .post("/api/bookings")
        .auth(accessToken, { type: "bearer" })
        .send(selection)
        .expect(201);

    expect(created.body.booking).toMatchObject({
        serviceId: selection.serviceId,
        slotId: selection.slotId,
        status: "PENDING"
    });

    const bookingId = created.body.booking.id as number;

    // 5. Verify the reserved slot disappears.
    const mine = await request(app).get("/api/bookings/me")
        .auth(accessToken, { type: "bearer" }).expect(200);
    expect(mine.body.bookings).toEqual([created.body.booking]);
    const details = await request(app).get(`/api/bookings/${bookingId}`)
        .auth(accessToken, { type: "bearer" }).expect(200);
    expect(details.body.booking).toMatchObject({ ...created.body.booking, customerId: customer });

    const afterBooking = await request(app)
        .get(availabilityPath)
        .query({ date })
        .expect(200);

    expect(afterBooking.body.slots).not.toEqual(
        expect.arrayContaining([
            expect.objectContaining({
                id: selection.slotId
            })
        ])
    );

    // 6. Cancel the booking through the actual API.
    const cancelled = await request(app)
        .patch(`/api/bookings/${bookingId}/cancel`)
        .auth(accessToken, { type: "bearer" })
        .expect(200);

    expect(cancelled.body.booking).toMatchObject({
        id: bookingId,
        status: "CANCELLED"
    });

    // 7. Verify the future slot becomes available again.
    const afterCancellation = await request(app)
        .get(availabilityPath)
        .query({ date })
        .expect(200);

    expect(afterCancellation.body.slots).toEqual(
        beforeBooking.body.slots
    );

    // 8. Verify the booking remains persisted as CANCELLED.
    const persisted = await pool.query(
        `
        SELECT customer_id, slot_id, status
        FROM bookings
        WHERE id = $1
        `,
        [bookingId]
    );

    expect(persisted.rows).toEqual([
        {
            customer_id: customer,
            slot_id: selection.slotId,
            status: "CANCELLED"
        }
    ]);
});
});
