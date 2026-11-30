import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { ApiError } from "../common/apiError";
import type { AuthRepository } from "./authRepository";
import type { AuthClaims, AuthUser } from "./types";

export class AuthService {
    constructor(
        private readonly repository: AuthRepository,
        private readonly jwtSecret: string
    ) {}

    async login(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
        if (!this.jwtSecret) {
            throw new ApiError(
                500,
                "AUTHENTICATION_NOT_CONFIGURED",
                "Authentication is not configured"
            );
        }

        const record = await this.repository.findByEmail(email);
        if (!record) {
            throw this.invalidCredentials();
        }

        const passwordMatches = await bcrypt.compare(password, record.password_hash);
        if (!passwordMatches) {
            throw this.invalidCredentials();
        }

        const claims: AuthClaims = {
            sub: record.id,
            name: record.name,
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

    private invalidCredentials(): ApiError {
        return new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }
}
