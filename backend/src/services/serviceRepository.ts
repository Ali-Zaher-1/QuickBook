import type { Pool } from "pg";

import type {
    ServiceRecord,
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
}
