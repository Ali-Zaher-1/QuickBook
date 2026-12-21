import type { Pool, PoolClient } from "pg";
import type { BookingStatus } from "../bookings/bookingStatus";
import type { AssignedBooking, CreateSlotResult, DeleteSlotResult, SlotInput, StaffSlot, StaffStore, StatusResult } from "./types";

interface SlotRecord {
    id: number;
    service_id: number;
    service_name: string;
    start_time: Date;
    end_time: Date;
    is_reserved: boolean;
    has_bookings: boolean;
}

interface BookingRecord {
    id: number;
    slot_id: number;
    service_id: number;
    service_name: string;
    start_time: Date;
    end_time: Date;
    status: BookingStatus;
    created_at: Date;
    customer_id: number;
    customer_name: string;
    staff_id: number;
}

function toSlot(row: SlotRecord): StaffSlot {
    return { id: row.id, serviceId: row.service_id, serviceName: row.service_name,
        startTime: row.start_time, endTime: row.end_time,
        isReserved: row.is_reserved, hasBookings: row.has_bookings };
}

function toBooking(row: BookingRecord): AssignedBooking {
    return { id: row.id, slotId: row.slot_id, serviceId: row.service_id,
        serviceName: row.service_name, startTime: row.start_time, endTime: row.end_time,
        status: row.status, createdAt: row.created_at,
        customerId: row.customer_id, customerName: row.customer_name };
}

const bookingFields = `b.id, b.slot_id, b.status, b.created_at, b.customer_id,
    u.name AS customer_name, s.staff_id, s.service_id, svc.name AS service_name,
    s.start_time, s.end_time`;
const bookingJoins = `FROM bookings b
    JOIN availability_slots s ON s.id = b.slot_id
    JOIN services svc ON svc.id = s.service_id
    JOIN users u ON u.id = b.customer_id`;

export class StaffRepository implements StaffStore {
    constructor(private readonly pool: Pool) {}

    private async transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
        const client = await this.pool.connect();
        try {
            await client.query("BEGIN");
            const result = await work(client);
            await client.query("COMMIT");
            return result;
        } catch (error) {
            await client.query("ROLLBACK");
            throw error;
        } finally {
            client.release();
        }
    }

    async findSlots(staffId: number): Promise<StaffSlot[]> {
        const { rows } = await this.pool.query<SlotRecord>(`
            SELECT s.id, s.service_id, svc.name AS service_name, s.start_time, s.end_time,
                EXISTS (SELECT 1 FROM bookings b WHERE b.slot_id = s.id
                    AND b.status <> 'CANCELLED') AS is_reserved,
                EXISTS (SELECT 1 FROM bookings b WHERE b.slot_id = s.id) AS has_bookings
            FROM availability_slots s JOIN services svc ON svc.id = s.service_id
            WHERE s.staff_id = $1 ORDER BY s.start_time, s.id
        `, [staffId]);
        return rows.map(toSlot);
    }

    createSlot(staffId: number, input: SlotInput): Promise<CreateSlotResult> {
        return this.transaction(async (client) => {
            // Serialize additions for this staff member, including across different services.
            // The next statement gets a fresh READ COMMITTED snapshot after acquiring the lock.
            await client.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [staffId]);
            const { rows: services } = await client.query<{ name: string; duration_minutes: number }>(`
                SELECT name, duration_minutes FROM services WHERE id = $1 AND is_active FOR SHARE
            `, [input.serviceId]);
            const service = services[0];
            if (!service) return { outcome: "service_not_found" };
            if (Date.parse(input.endTime) - Date.parse(input.startTime) !== service.duration_minutes * 60000) {
                return { outcome: "invalid_duration" };
            }
            const { rows: checks } = await client.query<{ past: boolean; overlap: boolean }>(`
                SELECT $2::timestamptz <= clock_timestamp() AS past,
                    EXISTS (SELECT 1 FROM availability_slots WHERE staff_id = $1
                        AND start_time < $3::timestamptz AND end_time > $2::timestamptz) AS overlap
            `, [staffId, input.startTime, input.endTime]);
            if (checks[0].past) return { outcome: "past" };
            if (checks[0].overlap) return { outcome: "overlap" };
            const { rows } = await client.query<SlotRecord>(`
                INSERT INTO availability_slots (staff_id, service_id, start_time, end_time)
                VALUES ($1, $2, $3, $4)
                RETURNING *, $5::text AS service_name, FALSE AS is_reserved, FALSE AS has_bookings
            `, [staffId, input.serviceId, input.startTime, input.endTime, service.name]);
            return { outcome: "created", slot: toSlot(rows[0]) };
        });
    }

    deleteSlot(staffId: number, id: number): Promise<DeleteSlotResult> {
        return this.transaction(async (client) => {
            // Booking creation share-locks the same row, preventing a delete/reserve race.
            const { rows } = await client.query<{ staff_id: number }>(
                "SELECT staff_id FROM availability_slots WHERE id = $1 FOR UPDATE", [id]);
            if (!rows[0]) return "not_found";
            if (rows[0].staff_id !== staffId) return "not_owner";
            const bookings = await client.query("SELECT id FROM bookings WHERE slot_id = $1 LIMIT 1", [id]);
            if (bookings.rows.length) return "has_bookings";
            await client.query("DELETE FROM availability_slots WHERE id = $1", [id]);
            return "deleted";
        });
    }

    async findBookings(staffId: number): Promise<AssignedBooking[]> {
        const { rows } = await this.pool.query<BookingRecord>(`
            SELECT ${bookingFields} ${bookingJoins}
            WHERE s.staff_id = $1 ORDER BY s.start_time, b.id
        `, [staffId]);
        return rows.map(toBooking);
    }

    updateStatus(staffId: number, id: number, status: BookingStatus,
        allowedFrom: readonly BookingStatus[]): Promise<StatusResult> {
        return this.transaction(async (client) => {
            // Use the same booking row lock as customer cancellation; read the current status.
            const { rows } = await client.query<BookingRecord>(`
                SELECT ${bookingFields} ${bookingJoins} WHERE b.id = $1 FOR UPDATE OF b
            `, [id]);
            const row = rows[0];
            if (!row) return { outcome: "not_found" };
            if (row.staff_id !== staffId) return { outcome: "not_owner" };
            if (!allowedFrom.includes(row.status)) return { outcome: "invalid_status" };
            await client.query("UPDATE bookings SET status = $2 WHERE id = $1", [id, status]);
            const booking = toBooking({ ...row, status });
            return { outcome: "updated", booking, change: { customerId: row.customer_id, booking } };
        });
    }
}
