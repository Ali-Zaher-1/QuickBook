import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { StaffRepository } from "../../src/staff/staffRepository";
import { StaffService } from "../../src/staff/staffService";
import { BookingRepository } from "../../src/bookings/bookingRepository";

const databaseUrl = process.env.QUICKBOOK_STAFF_TEST_DATABASE_URL;
const describeDatabase = databaseUrl ? describe : describe.skip;

describeDatabase("FR5 staff operations against isolated PostgreSQL", () => {
    const schema = `staff_test_${randomUUID().replace(/-/g, "")}`;
    const pool = new Pool({ connectionString: databaseUrl, options: `-c search_path=${schema}`,
        connectionTimeoutMillis: 2500 });
    const repository = new StaffRepository(pool);
    const publish = jest.fn();
    const service = new StaffService(repository, publish);
    const input = { serviceId: 1, startTime: "2099-01-01T10:00:00Z", endTime: "2099-01-01T10:30:00Z" };

    beforeAll(async () => {
        if (!/^staff_test_[a-f0-9]{32}$/.test(schema)) throw new Error("An isolated test schema is required");
        await pool.query(`CREATE SCHEMA "${schema}"`);
        await pool.query(await readFile(resolve(__dirname, "../../database/schema.sql"), "utf8"));
    });
    beforeEach(async () => {
        const { rows } = await pool.query<{ schema: string }>("SELECT current_schema() AS schema");
        if (rows[0].schema !== schema) throw new Error("Refusing to reset fixtures outside the isolated test schema");
        await pool.query(`
            TRUNCATE bookings, availability_slots, services, users RESTART IDENTITY;
            INSERT INTO users (name, email, password_hash, role) VALUES
                ('Customer', 'customer@staff.test', 'unused', 'CUSTOMER'),
                ('Staff A', 'a@staff.test', 'unused', 'STAFF'),
                ('Staff B', 'b@staff.test', 'unused', 'STAFF');
            INSERT INTO services (name, description, duration_minutes, price, is_active) VALUES
                ('Haircut', 'Haircut', 30, 20, TRUE), ('Trim', 'Trim', 30, 10, TRUE),
                ('Inactive', 'Inactive', 30, 20, FALSE);
        `);
        publish.mockClear();
    });
    afterAll(async () => {
        try { await pool.query(`DROP SCHEMA "${schema}" CASCADE`); } finally { await pool.end(); }
    });

    async function seedBooking(status = "PENDING") {
        const slot = await service.createSlot(2, input);
        const { rows } = await pool.query<{ id: number }>(
            "INSERT INTO bookings (customer_id, slot_id, status) VALUES (1, $1, $2) RETURNING id", [slot.id, status]);
        return { slot, id: rows[0].id };
    }

    it("persists and lists only own availability, including reservation flags", async () => {
        const { slot } = await seedBooking();
        await service.createSlot(3, input);
        expect(await service.getSlots(2)).toEqual([{ ...slot, isReserved: true, hasBookings: true }]);
        expect((await service.getSlots(3))).toHaveLength(1);
    });
    it("rejects inactive/missing services and incorrect service duration", async () => {
        await expect(service.createSlot(2, { ...input, serviceId: 3 })).rejects.toMatchObject({ statusCode: 404 });
        await expect(service.createSlot(2, { ...input, serviceId: 99 })).rejects.toMatchObject({ statusCode: 404 });
        await expect(service.createSlot(2, { ...input, endTime: "2099-01-01T10:15:00Z" }))
            .rejects.toMatchObject({ code: "INVALID_SLOT_DURATION" });
        expect(await service.getSlots(2)).toEqual([]);
    });
    it("serializes concurrent overlapping availability across services", async () => {
        const results = await Promise.allSettled([
            service.createSlot(2, input),
            service.createSlot(2, { serviceId: 2, startTime: "2099-01-01T10:15:00Z", endTime: "2099-01-01T10:45:00Z" })
        ]);
        expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
        const rejected = results.find(result => result.status === "rejected") as PromiseRejectedResult;
        expect(rejected.reason).toMatchObject({ code: "SLOT_OVERLAP" });
        expect(await service.getSlots(2)).toHaveLength(1);
    });
    it("allows adjacent slots and the same time for different staff", async () => {
        await service.createSlot(2, input);
        await service.createSlot(2, { ...input, startTime: input.endTime, endTime: "2099-01-01T11:00:00Z" });
        await service.createSlot(3, input);
        expect(await service.getSlots(2)).toHaveLength(2);
    });
    it("removes only unbooked own slots", async () => {
        const slot = await service.createSlot(2, input);
        await expect(service.deleteSlot(3, slot.id)).rejects.toMatchObject({ statusCode: 403 });
        await service.deleteSlot(2, slot.id);
        expect(await service.getSlots(2)).toEqual([]);
        await expect(service.deleteSlot(2, slot.id)).rejects.toMatchObject({ statusCode: 404 });
    });
    it.each(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"])("preserves %s booking history on delete", async (status) => {
        const { slot } = await seedBooking(status);
        await expect(service.deleteSlot(2, slot.id)).rejects.toMatchObject({ code: "SLOT_HAS_BOOKINGS" });
        expect((await service.getSlots(2))[0]).toMatchObject({ hasBookings: true, isReserved: status !== "CANCELLED" });
    });
    it("lists only assigned bookings and denies another staff member's status change", async () => {
        const { id } = await seedBooking();
        expect((await service.getBookings(2))[0]).toMatchObject({ id, customerId: 1, customerName: "Customer" });
        expect(await service.getBookings(3)).toEqual([]);
        await expect(service.updateStatus(3, id, "CONFIRMED")).rejects.toMatchObject({ statusCode: 403 });
        expect(publish).not.toHaveBeenCalled();
    });
    it("allows completion before the scheduled time under the agreed status-only rule", async () => {
        const { id } = await seedBooking();
        expect(Date.parse(input.startTime)).toBeGreaterThan(Date.now());
        await expect(service.updateStatus(2, id, "COMPLETED")).rejects.toMatchObject({ statusCode: 409 });
        expect((await service.updateStatus(2, id, "CONFIRMED")).status).toBe("CONFIRMED");
        expect((await service.updateStatus(2, id, "COMPLETED")).status).toBe("COMPLETED");
        expect(publish.mock.calls.map(([change]) => change.booking.status)).toEqual(["CONFIRMED", "COMPLETED"]);
        expect((await service.getBookings(2))[0].status).toBe("COMPLETED");
    });
    it.each(["CANCELLED", "COMPLETED"])("rejects both transitions from terminal %s", async (status) => {
        const { id } = await seedBooking(status);
        await expect(service.updateStatus(2, id, "CONFIRMED")).rejects.toMatchObject({ statusCode: 409 });
        await expect(service.updateStatus(2, id, "COMPLETED")).rejects.toMatchObject({ statusCode: 409 });
        expect(publish).not.toHaveBeenCalled();
    });
    it("serializes duplicate confirmations and rejects a missing booking", async () => {
        const { id } = await seedBooking();
        const results = await Promise.allSettled([service.updateStatus(2, id, "CONFIRMED"), service.updateStatus(2, id, "CONFIRMED")]);
        expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
        expect(publish).toHaveBeenCalledTimes(1);
        await expect(service.updateStatus(2, 999, "CONFIRMED")).rejects.toMatchObject({ statusCode: 404 });
    });
    it("keeps cancellation terminal when it races with confirmation", async () => {
        const { id } = await seedBooking();
        const bookings = new BookingRepository(pool);
        const results = await Promise.allSettled([
            service.updateStatus(2, id, "CONFIRMED"), bookings.cancel(id, 1, ["PENDING", "CONFIRMED"])
        ]);
        expect(results[1]).toMatchObject({ status: "fulfilled", value: { outcome: "cancelled" } });
        expect((await service.getBookings(2))[0].status).toBe("CANCELLED");
    });
    it("safely resolves concurrent booking creation and slot deletion", async () => {
        const slot = await service.createSlot(2, input);
        const results = await Promise.allSettled([
            new BookingRepository(pool).create(1, { serviceId: 1, slotId: slot.id }), service.deleteSlot(2, slot.id)
        ]);
        const { rows } = await pool.query<{ count: string }>("SELECT count(*) FROM bookings WHERE slot_id = $1", [slot.id]);
        const remaining = await service.getSlots(2);
        expect(Number(rows[0].count)).toBe(remaining.length);
        expect(results.some(result => result.status === "fulfilled")).toBe(true);
    });
});
