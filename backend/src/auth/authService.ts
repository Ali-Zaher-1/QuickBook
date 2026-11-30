import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { AuthRepository } from "./authRepository";
import type { AuthClaims, AuthUser } from "./types";

export class AuthenticationError extends Error {
    constructor(
        message: string,
        public readonly statusCode: number
    ) {
        super(message);
        this.name = "AuthenticationError";
    }
}

export class AuthService {
    constructor(
        private readonly repository: AuthRepository,
        private readonly jwtSecret: string
    ) {}

    async login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
        if (!this.jwtSecret) {
            throw new AuthenticationError("Authentication is not configured", 500);
        }

        const record = await this.repository.findByEmail(email);
        if (!record) {
            throw new AuthenticationError("Invalid email or password", 401);
        }

        const passwordMatches = await bcrypt.compare(password, record.password_hash);
        if (!passwordMatches) {
            throw new AuthenticationError("Invalid email or password", 401);
        }

        const claims: AuthClaims = {
            sub: record.id,
            email: record.email,
            role: record.role
        };

        const token = jwt.sign(claims, this.jwtSecret, { expiresIn: "1h" });
        const user: AuthUser = {
            id: record.id,
            name: record.name,
            email: record.email,
            role: record.role
        };

        return { token, user };
    }
}
