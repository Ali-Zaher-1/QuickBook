/**
 * Real PostgreSQL integration tests for FR2 and FR3.
 *
 * Traceability: FR2, FR3, US01
 *
 * Uses the actual ServiceService and ServiceRepository
 * with an isolated PostgreSQL test database.
 *
 * AI assistance: ChatGPT assisted in drafting these tests.
 */

import { config } from "dotenv";
import { Pool } from "pg";
import { randomUUID } from "node:crypto";

import { ServiceRepository } from "../../src/services/serviceRepository";
import { ServiceService } from "../../src/services/serviceService";

type BookingStatus =
    | "PENDING"
    | "CONFIRMED"
    | "COMPLETED"
    | "CANCELLED";

describe("Services and Availability - Real PostgreSQL", () => {

    let pool: Pool | undefined;
    let service: ServiceService;

    let safeDatabase = false;

    const fixtureKey = randomUUID();

    const userIds: number[] = [];
    const serviceIds: number[] = [];
    const slotIds: number[] = [];
    const bookingIds: number[] = [];

    let customerId: number;
    let staffId: number;

    let haircutId: number;
    let beardTrimId: number;
    let inactiveServiceId: number;

    let yesterday: string;
    let tomorrow: string;
    let followingDay: string;

    let earlySlotId: number;
    let pendingSlotId: number;
    let confirmedSlotId: number;
    let completedSlotId: number;
    let cancelledSlotId: number;
    let rebookedSlotId: number;
    let lateSlotId: number;

    let beardSlotId: number;
    let followingDaySlotId: number;
    let pastSlotId: number;

    function getPool(): Pool {
        if (!pool || !safeDatabase) {
            throw new Error(
                "Test database connection has not been verified"
            );
        }

        return pool;
    }

    async function createUser(
        role: "CUSTOMER" | "STAFF"
    ): Promise<number> {

        const result = await getPool().query<{ id: number }>(
            `
            INSERT INTO users (
                name,
                email,
                password_hash,
                role
            )
            VALUES ($1, $2, $3, $4)
            RETURNING id
            `,
            [
                `Test ${role}`,
                `${fixtureKey}-${role.toLowerCase()}@test.invalid`,
                "unused-test-password-hash",
                role
            ]
        );

        const id = result.rows[0].id;

        userIds.push(id);

        return id;
    }

    async function createService(
        name: string,
        active: boolean
    ): Promise<number> {

        const result = await getPool().query<{ id: number }>(
            `
            INSERT INTO services (
                name,
                description,
                duration_minutes,
                price,
                is_active
            )
            VALUES ($1, $2, $3, $4, $5)
            RETURNING id
            `,
            [
                `${name} ${fixtureKey}`,
                "Database integration test fixture",
                30,
                15,
                active
            ]
        );

        const id = result.rows[0].id;

        serviceIds.push(id);

        return id;
    }

    async function createSlot(
        serviceId: number,
        date: string,
        time: string
    ): Promise<number> {

        const result = await getPool().query<{ id: number }>(
            `
            INSERT INTO availability_slots (
                service_id,
                staff_id,
                start_time,
                end_time
            )
            VALUES (
                $1,
                $2,
                ($3::date + $4::time)
                    AT TIME ZONE 'Europe/Berlin',
                (
                    ($3::date + $4::time)
                    AT TIME ZONE 'Europe/Berlin'
                ) + INTERVAL '30 minutes'
            )
            RETURNING id
            `,
            [serviceId, staffId, date, time]
        );

        const id = result.rows[0].id;

        slotIds.push(id);

        return id;
    }

    async function createBooking(
        slotId: number,
        status: BookingStatus
    ): Promise<void> {

        const result = await getPool().query<{ id: number }>(
            `
            INSERT INTO bookings (
                customer_id,
                slot_id,
                status
            )
            VALUES ($1, $2, $3)
            RETURNING id
            `,
            [customerId, slotId, status]
        );

        bookingIds.push(result.rows[0].id);
    }

    beforeAll(async () => {

        // Load only the dedicated test configuration.
        const environment = config({
            path: ".env.test",
            override: true
        });

        if (environment.error) {
            throw new Error(
                "Unable to load .env.test"
            );
        }

        const settings = environment.parsed;

        // Fail-fast safety checks before connecting.
        if (
            !settings ||
            settings.TEST_DB_NAME !== "quickbook_test" ||
            settings.TEST_DB_USER !== "quickbook_test_app"
        ) {
            throw new Error(
                "Database tests require quickbook_test " +
                "and quickbook_test_app"
            );
        }

        if (
            !settings.TEST_DB_HOST ||
            !settings.TEST_DB_PORT ||
            !settings.TEST_DB_PASSWORD
        ) {
            throw new Error(
                "Missing test database connection settings"
            );
        }

        pool = new Pool({
            host: settings.TEST_DB_HOST,
            port: Number(settings.TEST_DB_PORT),
            database: settings.TEST_DB_NAME,
            user: settings.TEST_DB_USER,
            password: settings.TEST_DB_PASSWORD,
            connectionTimeoutMillis: 5000
        });

        // Verify the actual connected database and account.
        const connection = await pool.query<{
            database_name: string;
            user_name: string;
        }>(`
            SELECT
                current_database() AS database_name,
                current_user AS user_name
        `);

        const identity = connection.rows[0];

        if (
            identity.database_name !== "quickbook_test" ||
            identity.user_name !== "quickbook_test_app"
        ) {
            throw new Error(
                "Unsafe database connection. Tests aborted."
            );
        }

        safeDatabase = true;

        // Use the real repository and service.
        service = new ServiceService(
            new ServiceRepository(pool)
        );

        // Generate dynamic dates using Berlin local time.
        const dates = await getPool().query<{
            yesterday: string;
            tomorrow: string;
            following_day: string;
        }>(`
            SELECT
                TO_CHAR(today - 1, 'YYYY-MM-DD') AS yesterday,
                TO_CHAR(today + 1, 'YYYY-MM-DD') AS tomorrow,
                TO_CHAR(today + 2, 'YYYY-MM-DD') AS following_day
            FROM (
                SELECT
                    (
                        CURRENT_TIMESTAMP
                        AT TIME ZONE 'Europe/Berlin'
                    )::date AS today
            ) AS berlin_date
        `);

        yesterday = dates.rows[0].yesterday;
        tomorrow = dates.rows[0].tomorrow;
        followingDay = dates.rows[0].following_day;

        // Arrange users.
        customerId = await createUser("CUSTOMER");
        staffId = await createUser("STAFF");

        // Arrange services.
        haircutId = await createService(
            "Test Haircut",
            true
        );

        beardTrimId = await createService(
            "Test Beard Trim",
            true
        );

        inactiveServiceId = await createService(
            "Test Hair Coloring",
            false
        );

        // Insert slots out of chronological order.
        lateSlotId = await createSlot(
            haircutId,
            tomorrow,
            "11:30"
        );

        earlySlotId = await createSlot(
            haircutId,
            tomorrow,
            "09:00"
        );

        cancelledSlotId = await createSlot(
            haircutId,
            tomorrow,
            "11:00"
        );

        pendingSlotId = await createSlot(
            haircutId,
            tomorrow,
            "09:30"
        );

        confirmedSlotId = await createSlot(
            haircutId,
            tomorrow,
            "10:00"
        );

        completedSlotId = await createSlot(
            haircutId,
            tomorrow,
            "10:30"
        );

        // Additional filtering fixtures.
        beardSlotId = await createSlot(
            beardTrimId,
            tomorrow,
            "12:00"
        );

        followingDaySlotId = await createSlot(
            haircutId,
            followingDay,
            "09:00"
        );

        pastSlotId = await createSlot(
            haircutId,
            yesterday,
            "09:00"
        );

        rebookedSlotId = await createSlot(haircutId, tomorrow, "12:30");

        // Direct booking inserts are test fixtures,
        // not an implementation of FR4.
        await createBooking(pendingSlotId, "PENDING");

        await createBooking(
            confirmedSlotId,
            "CONFIRMED"
        );

        await createBooking(
            completedSlotId,
            "COMPLETED"
        );

        await createBooking(
            cancelledSlotId,
            "CANCELLED"
        );

        // DT-FR3-07: a cancellation can coexist with a newer reservation.
        await createBooking(rebookedSlotId, "CANCELLED");
        await createBooking(rebookedSlotId, "PENDING");

    }, 30000);

    afterAll(async () => {

        if (!pool) {
            return;
        }

        try {
            // Never delete records from an unverified database.
            if (safeDatabase) {

                // Delete only records created by this suite.
                // Foreign-key dependency order is important.
                await pool.query(
                    "DELETE FROM bookings WHERE id = ANY($1::int[])",
                    [bookingIds]
                );

                await pool.query(
                    "DELETE FROM availability_slots WHERE id = ANY($1::int[])",
                    [slotIds]
                );

                await pool.query(
                    "DELETE FROM services WHERE id = ANY($1::int[])",
                    [serviceIds]
                );

                await pool.query(
                    "DELETE FROM users WHERE id = ANY($1::int[])",
                    [userIds]
                );
            }
        } finally {
            await pool.end();
        }

    }, 30000);

    it("DB-FR2-01: includes active services and excludes inactive services", async () => {

        // Act
        const result = await service.getActiveServices();

        const ids = result.map(item => item.id);

        // Assert
        expect(ids).toContain(haircutId);
        expect(ids).toContain(beardTrimId);
        expect(ids).not.toContain(inactiveServiceId);
    });

    it("DB-FR3-01: restricts slots to the selected service", async () => {

        // Act
        const result = await service.getAvailableSlots(
            beardTrimId,
            tomorrow
        );

        // Assert
        expect(result.map(slot => slot.id))
            .toEqual([beardSlotId]);

        expect(result.every(
            slot => slot.serviceId === beardTrimId
        )).toBe(true);
    });

    it("DB-FR3-02: restricts slots to the selected Berlin date", async () => {

        // Act
        const result = await service.getAvailableSlots(
            haircutId,
            followingDay
        );

        // Assert
        expect(result.map(slot => slot.id))
            .toEqual([followingDaySlotId]);
    });

    it("DB-FR3-03: excludes PENDING, CONFIRMED and COMPLETED reservations", async () => {

        // Act
        const result = await service.getAvailableSlots(
            haircutId,
            tomorrow
        );

        const ids = result.map(slot => slot.id);

        // Assert
        expect(ids).not.toContain(pendingSlotId);
        expect(ids).not.toContain(confirmedSlotId);
        expect(ids).not.toContain(completedSlotId);

        expect(ids).toContain(earlySlotId);
    });

    it("DB-FR3-04: includes future slots with CANCELLED bookings", async () => {

        // Act
        const result = await service.getAvailableSlots(
            haircutId,
            tomorrow
        );

        // Assert
        expect(result.map(slot => slot.id))
            .toContain(cancelledSlotId);
    });

    it("DB-FR3-05: excludes past appointment slots", async () => {

        // Act
        const result = await service.getAvailableSlots(
            haircutId,
            yesterday
        );

        // Assert
        expect(result.map(slot => slot.id))
            .not.toContain(pastSlotId);

        expect(result).toEqual([]);
    });

    it("DB-FR3-06: returns available slots in chronological order", async () => {

        // Act
        const result = await service.getAvailableSlots(
            haircutId,
            tomorrow
        );

        // Assert
        expect(result.map(slot => slot.id)).toEqual([
            earlySlotId,
            cancelledSlotId,
            lateSlotId
        ]);
    });

    it("DB-FR3-07: hides a cancelled slot that has been booked again", async () => {
        const slots = await service.getAvailableSlots(haircutId, tomorrow);
        const ids = slots.map(slot => slot.id);

        // A cancelled-only slot remains visible. A new reservation blocks it.
        expect(ids).toContain(cancelledSlotId);
        expect(ids).not.toContain(rebookedSlotId);
    });
});
