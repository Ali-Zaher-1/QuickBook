import type { Pool } from "pg";
import type { AuthRecord } from "./types";

export class AuthRepository {
    constructor(private readonly pool: Pool) {}

    async findByEmail(email: string): Promise<AuthRecord | null> {
        const result = await this.pool.query<AuthRecord>(
            `SELECT id, name, email, password_hash, role
             FROM users
             WHERE email = $1`,
            [email]
        );

        return result.rows[0] ?? null;
    }
}
