
import type { Pool } from "pg";

import type {
    ServiceRecord,
    ServiceAvailabilityRecord,
    AvailabilitySlotRecord,
    ServiceRepositoryContract
} from "./types";

export class ServiceRepository
    implements ServiceRepositoryContract {

    constructor(private readonly pool: Pool) {}

    async findActiveServices(): Promise<ServiceRecord[]> {
        const result = await this.pool.query<ServiceRecord>(`
            SELECT
                id,
                name,
                description,
                duration_minutes,
                price
            FROM services
            WHERE is_active = TRUE
            ORDER BY id
        `);

        return result.rows;
    }

    async findServiceById(
        serviceId: number
    ): Promise<ServiceAvailabilityRecord | null> {
        const result =
            await this.pool.query<ServiceAvailabilityRecord>({
                ...(process.env.QUICKBOOK_PREPARED_QUERIES === "true" ? { name: "quickbook-service-active-v1" } : {}),
                text: `
                SELECT
                    id,
                    is_active
                FROM services
                WHERE id = $1
            `,
                values: [serviceId]
            });

        return result.rows[0] ?? null;
    }

    async findAvailableSlots(
        serviceId: number,
        date: string
    ): Promise<AvailabilitySlotRecord[]> {
        const result =
            await this.pool.query<AvailabilitySlotRecord>({
                ...(process.env.QUICKBOOK_PREPARED_QUERIES === "true" ? { name: "quickbook-available-slots-v1" } : {}),
                text: `
                SELECT
                    s.id,
                    s.service_id,
                    s.start_time,
                    s.end_time
                FROM availability_slots s
                WHERE s.service_id = $1
                    AND s.start_time >= (
                        $2::date::timestamp
                        AT TIME ZONE 'Europe/Berlin'
                    )
                    AND s.start_time < (
                        ($2::date + 1)::timestamp
                        AT TIME ZONE 'Europe/Berlin'
                    )
                    AND s.start_time > CURRENT_TIMESTAMP
                    AND NOT EXISTS (
                        SELECT 1
                        FROM bookings b
                        WHERE b.slot_id = s.id
                            AND b.status <> 'CANCELLED'
                    )
                ORDER BY s.start_time, s.id
            `,
                values: [serviceId, date]
            });

        return result.rows;
    }
}
