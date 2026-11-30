import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { ApiError } from "../common/apiError";
import type { AuthClaims, UserRole } from "./types";

const authClaimsSchema = z.object({
    sub: z.number().int().positive(),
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

export function requireAuth(jwtSecret: string) {
    return (req: Request, res: Response, next: NextFunction): void => {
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

        try {
            const verified = authClaimsSchema.parse(jwt.verify(
                authorization.slice("Bearer ".length),
                jwtSecret
            ));
            req.auth = verified satisfies AuthClaims;
            next();
        } catch {
            next(new ApiError(
                401,
                "INVALID_TOKEN",
                "Invalid or expired access token"
            ));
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
