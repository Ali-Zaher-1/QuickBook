import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { requireAuth, requireRole } from "../../src/auth/authMiddleware";

describe("authentication middleware", () => {
    const secret = "middleware-test-secret";
    const app = express();

    app.get(
        "/protected",
        requireAuth(secret),
        (_req, res) => res.status(200).json({ ok: true })
    );
    app.get(
        "/admin",
        requireAuth(secret),
        requireRole("ADMIN"),
        (_req, res) => res.status(200).json({ ok: true })
    );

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

    it("returns 403 when the role is not allowed", async () => {
        const token = jwt.sign(
            { sub: 1, email: "customer@quickbook.test", role: "CUSTOMER" },
            secret
        );
        const response = await request(app)
            .get("/admin")
            .set("Authorization", `Bearer ${token}`);
        expect(response.status).toBe(403);
    });
});
