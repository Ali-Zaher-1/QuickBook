import type { Pool } from "pg";
import type { BookingStatus } from "./bookingStatus";
import type { Booking, BookingDetails, BookingSelection, BookingStore, CancellationResult } from "./types";

interface BookingRecord {
    id: number;
    service_id: number;
    slot_id: number;
    service_name: string;
    start_time: Date;
    end_time: Date;
    status: BookingStatus;
    created_at: Date;
}

function toBooking(row: BookingRecord): Booking {
    return {
        id: row.id,
        serviceId: row.service_id,
        slotId: row.slot_id,
        serviceName: row.service_name,
        startTime: row.start_time,
        endTime: row.end_time,
        status: row.status,
        createdAt: row.created_at
    };
}

interface DetailRecord extends BookingRecord {
    customer_id: number;
    customer_name: string;
    staff_id: number;
    staff_name: string;
}

const detailsQuery = `
    SELECT b.id, b.customer_id, customer.name AS customer_name, b.slot_id,
        slot.service_id, service.name AS service_name, slot.staff_id,
        staff.name AS staff_name, slot.start_time, slot.end_time, b.status, b.created_at
    FROM bookings b
    JOIN users customer ON customer.id = b.customer_id
    JOIN availability_slots slot ON slot.id = b.slot_id
    JOIN services service ON service.id = slot.service_id
    JOIN users staff ON staff.id = slot.staff_id`;

function toDetails(row: DetailRecord): BookingDetails {
    return {
        ...toBooking(row),
        customerId: row.customer_id,
        customerName: row.customer_name,
        staffId: row.staff_id,
        staffName: row.staff_name
    };
}

export class BookingRepository implements BookingStore {
    constructor(private readonly pool: Pool) {}

    async findById(id: number): Promise<BookingDetails | null> {
        const { rows } = await this.pool.query<DetailRecord>(
            `${detailsQuery} WHERE b.id = $1`, [id]);
        return rows[0] ? toDetails(rows[0]) : null;
    }

    async findAll(): Promise<BookingDetails[]> {
        const { rows } = await this.pool.query<DetailRecord>(
            `${detailsQuery} ORDER BY slot.start_time, b.id`);
        return rows.map(toDetails);
    }

    async create(customerId: number, { serviceId, slotId }: BookingSelection): Promise<Booking | null> {
        // Share-lock eligibility rows while the unique index arbitrates concurrent inserts.
        const { rows } = await this.pool.query<BookingRecord>(`
            WITH eligible_slot AS (
                SELECT s.id, s.service_id, s.start_time, s.end_time, svc.name AS service_name
                FROM availability_slots s
                JOIN services svc ON svc.id = s.service_id
                WHERE s.id = $1 AND s.service_id = $2
                    AND svc.is_active AND s.start_time > CURRENT_TIMESTAMP
                FOR SHARE OF s, svc
            ),
            reserved AS (
                INSERT INTO bookings (customer_id, slot_id)
                SELECT $3, id FROM eligible_slot
                ON CONFLICT (slot_id) WHERE status <> 'CANCELLED' DO NOTHING
                RETURNING id, slot_id, status, created_at
            )
            SELECT r.*, s.service_id, s.service_name, s.start_time, s.end_time
            FROM reserved r
            JOIN eligible_slot s ON s.id = r.slot_id
        `, [slotId, serviceId, customerId]);

        return rows[0] ? toBooking(rows[0]) : null;
    }

    async findByCustomer(customerId: number): Promise<Booking[]> {
        const { rows } = await this.pool.query<BookingRecord>(`
            SELECT b.id, b.slot_id, b.status, b.created_at,
                s.service_id, svc.name AS service_name, s.start_time, s.end_time
            FROM bookings b
            JOIN availability_slots s ON s.id = b.slot_id
            JOIN services svc ON svc.id = s.service_id
            WHERE b.customer_id = $1
            ORDER BY b.created_at DESC, b.id DESC
        `, [customerId]);

        return rows.map(toBooking);
    }

    async cancel(
        id: number,
        customerId: number,
        allowedStatuses: readonly BookingStatus[]
    ): Promise<CancellationResult> {
        // Read and lock the current status before attempting the update in the same statement.
        const { rows } = await this.pool.query<BookingRecord & { customer_id: number; changed: boolean }>(`
            WITH target AS (
                SELECT id, slot_id, customer_id, status, created_at
                FROM bookings
                WHERE id = $1
                FOR UPDATE
            ),
            cancelled AS (
                UPDATE bookings b
                SET status = 'CANCELLED'
                FROM target t
                WHERE b.id = t.id AND t.customer_id = $2 AND t.status = ANY($3::text[])
                RETURNING b.id, b.status
            )
            SELECT t.id, t.slot_id, t.customer_id, t.created_at,
                COALESCE(c.status, t.status) AS status, c.id IS NOT NULL AS changed,
                s.service_id, svc.name AS service_name, s.start_time, s.end_time
            FROM target t
            JOIN availability_slots s ON s.id = t.slot_id
            JOIN services svc ON svc.id = s.service_id
            LEFT JOIN cancelled c ON c.id = t.id
        `, [id, customerId, allowedStatuses]);

        const row = rows[0];
        if (!row) {
            return { outcome: "not_found" };
        }
        if (row.customer_id !== customerId) {
            return { outcome: "not_owner" };
        }
        return row.changed
            ? { outcome: "cancelled", booking: toBooking(row) }
            : { outcome: "invalid_status" };
    }
}
