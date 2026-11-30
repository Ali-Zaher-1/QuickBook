import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import type { AuthClaims, UserRole } from "./types";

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
            res.status(500).json({ error: "Authentication is not configured" });
            return;
        }

        const authorization = req.header("Authorization");
        if (!authorization?.startsWith("Bearer ")) {
            res.status(401).json({ error: "Authentication required" });
            return;
        }

        try {
            const verified = jwt.verify(
                authorization.slice("Bearer ".length),
                jwtSecret
            );
            if (
                typeof verified === "string"
                || typeof verified.sub !== "number"
                || typeof verified.email !== "string"
                || !["CUSTOMER", "STAFF", "ADMIN"].includes(verified.role as string)
            ) {
                res.status(401).json({ error: "Invalid or expired access token" });
                return;
            }

            req.auth = verified as unknown as AuthClaims;
            next();
        } catch {
            res.status(401).json({ error: "Invalid or expired access token" });
        }
    };
}

export function requireRole(...allowedRoles: UserRole[]) {
    return (req: Request, res: Response, next: NextFunction): void => {
        if (!req.auth) {
            res.status(401).json({ error: "Authentication required" });
            return;
        }
        if (!allowedRoles.includes(req.auth.role)) {
            res.status(403).json({ error: "Forbidden: insufficient role" });
            return;
        }
        next();
    };
}
