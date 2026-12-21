import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { requireAuth, requireRole } from "../../src/auth/authMiddleware";
import { errorHandler } from "../../src/common/apiError";
import type { UserRole } from "../../src/auth/types";

describe("authentication middleware", () => {
    const secret = "middleware-test-secret";
    const app = express();
    const rolesByUser: Record<number, UserRole> = {
        1: "CUSTOMER",
        2: "STAFF",
        3: "ADMIN"
    } as const;
    const repository = {
        findById: jest.fn(async (id: number) => ({
            id,
            name: "Test User",
            email: "user@quickbook.test",
            role: rolesByUser[id]
        }))
    };

    app.get(
        "/protected",
        requireAuth(secret, repository),
        (_req, res) => res.status(200).json({ ok: true })
    );
    app.get(
        "/admin",
        requireAuth(secret, repository),
        requireRole("ADMIN"),
        (_req, res) => res.status(200).json({ ok: true })
    );
    for (const role of ["CUSTOMER", "STAFF", "ADMIN"] as const) {
        app.get(
            `/role/${role}`,
            requireAuth(secret, repository),
            requireRole(role),
            (req, res) => res.status(200).json({ ok: true, userId: req.auth?.sub })
        );
    }
    app.use(errorHandler);

    it("returns 401 when no token is supplied", async () => {
        const response = await request(app).get("/protected");
        expect(response.status).toBe(401);
    });

    it("returns 401 for an invalid token", async () => {
        const response = await request(app)
            .get("/protected")
            .set("Authorization", "Bearer invalid-token");
        expect(response.status).toBe(401);
    });

    it("returns 401 for an expired token", async () => {
        const token = jwt.sign(
            { sub: 1, name: "Customer", email: "customer@quickbook.test", role: "CUSTOMER" },
            secret,
            { expiresIn: -1 }
        );
        const response = await request(app)
            .get("/protected")
            .set("Authorization", `Bearer ${token}`);

        expect(response.status).toBe(401);
    });

    it("returns 403 when the role is not allowed", async () => {
        const token = jwt.sign(
            { sub: 1, name: "Customer", email: "customer@quickbook.test", role: "CUSTOMER" },
            secret
        );
        const response = await request(app)
            .get("/admin")
            .set("Authorization", `Bearer ${token}`);
        expect(response.status).toBe(403);
        expect(response.body.error.code).toBe("FORBIDDEN");
    });

    it.each([
        ["CUSTOMER", 1],
        ["STAFF", 2],
        ["ADMIN", 3]
    ] as const)(
        "allows the %s role on its protected endpoint",
        async (role, userId) => {
            const token = jwt.sign(
                { sub: userId, name: "Test User", email: "user@quickbook.test", role },
                secret
            );
            const response = await request(app)
                .get(`/role/${role}`)
                .set("Authorization", `Bearer ${token}`);
            expect(response.status).toBe(200);
        }
    );
});
