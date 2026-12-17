import type { Pool } from "pg";
import type { BookingRecord } from "./types";

const bookingFields = `
    SELECT
        b.id,
        b.customer_id,
        customer.name AS customer_name,
        b.slot_id,
        service.name AS service_name,
        slot.staff_id,
        staff.name AS staff_name,
        slot.start_time,
        slot.end_time,
        b.status,
        b.created_at
    FROM bookings b
    JOIN users customer ON customer.id = b.customer_id
    JOIN availability_slots slot ON slot.id = b.slot_id
    JOIN services service ON service.id = slot.service_id
    JOIN users staff ON staff.id = slot.staff_id
`;

export class BookingRepository {
    constructor(private readonly pool: Pool) {}

    async findForCustomer(customerId: number): Promise<BookingRecord[]> {
        const result = await this.pool.query<BookingRecord>(
            `${bookingFields}
             WHERE b.customer_id = $1
             ORDER BY slot.start_time`,
            [customerId]
        );

        return result.rows;
    }

    async findForStaff(staffId: number): Promise<BookingRecord[]> {
        const result = await this.pool.query<BookingRecord>(
            `${bookingFields}
             WHERE slot.staff_id = $1
             ORDER BY slot.start_time`,
            [staffId]
        );

        return result.rows;
    }

    async findAll(): Promise<BookingRecord[]> {
        const result = await this.pool.query<BookingRecord>(
            `${bookingFields}
             ORDER BY slot.start_time`
        );

        return result.rows;
    }

    async findById(id: number): Promise<BookingRecord | null> {
        const result = await this.pool.query<BookingRecord>(
            `${bookingFields}
             WHERE b.id = $1`,
            [id]
        );

        return result.rows[0] ?? null;
    }
}
