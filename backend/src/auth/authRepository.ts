import type { Pool } from "pg";
import type { AuthRecord, AuthUser } from "./types";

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

    async findById(id: number): Promise<AuthUser | null> {
        const result = await this.pool.query<AuthUser>(
            `SELECT id, name, email, role
             FROM users
             WHERE id = $1`,
            [id]
        );

        return result.rows[0] ?? null;
    }

    async findAllUsers(): Promise<AuthUser[]> {
        const result = await this.pool.query<AuthUser>(
            `SELECT id, name, email, role
             FROM users
             ORDER BY id`
        );

        return result.rows;
    }
}
