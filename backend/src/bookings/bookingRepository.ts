import type { Pool } from "pg";
import type { BookingStatus } from "./bookingStatus";
import type { Booking, BookingSelection, BookingStore, CancellationResult } from "./types";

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

export class BookingRepository implements BookingStore {
    constructor(private readonly pool: Pool) {}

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
