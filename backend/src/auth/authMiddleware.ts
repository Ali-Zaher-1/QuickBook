import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { ApiError } from "../common/apiError";
import type { AuthClaims, AuthUser, UserRole } from "./types";
import type { AuthRepository } from "./authRepository";

const authClaimsSchema = z.object({
    sub: z.number().int().positive().max(2147483647),
    name: z.string(),
    email: z.string().email(),
    role: z.enum(["CUSTOMER", "STAFF", "ADMIN"])
});

declare global {
    namespace Express {
        interface Request {
            auth?: AuthClaims;
        }
    }
}

export function requireAuth(jwtSecret: string, repository: Pick<AuthRepository, "findById">) {
    return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
        if (!jwtSecret) {
            next(new ApiError(
                500,
                "AUTHENTICATION_NOT_CONFIGURED",
                "Authentication is not configured"
            ));
            return;
        }

        const authorization = req.header("Authorization");
        if (!authorization?.startsWith("Bearer ")) {
            next(new ApiError(401, "UNAUTHENTICATED", "Authentication required"));
            return;
        }

        let claims: AuthClaims;
        try {
            claims = authClaimsSchema.parse(jwt.verify(
                authorization.slice("Bearer ".length),
                jwtSecret
            ));
        } catch {
            next(new ApiError(
                401,
                "INVALID_TOKEN",
                "Invalid or expired access token"
            ));
            return;
        }

        try {
            const user: AuthUser | null = await repository.findById(claims.sub);
            if (!user) {
                next(new ApiError(401, "INVALID_TOKEN", "Invalid or expired access token"));
                return;
            }
            req.auth = {
                sub: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            };
            next();
        } catch (error) {
            next(error);
        }
    };
}

export function requireRole(...allowedRoles: UserRole[]) {
    return (req: Request, res: Response, next: NextFunction): void => {
        if (!req.auth) {
            next(new ApiError(401, "UNAUTHENTICATED", "Authentication required"));
            return;
        }
        if (!allowedRoles.includes(req.auth.role)) {
            next(new ApiError(403, "FORBIDDEN", "Forbidden: insufficient role"));
            return;
        }
        next();
    };
}
