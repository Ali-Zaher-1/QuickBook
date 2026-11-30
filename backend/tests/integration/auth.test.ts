import bcrypt from "bcryptjs";
import request from "supertest";
import app from "../../src/app";
import pool from "../../src/config/database";

jest.mock("../../src/config/database", () => ({
    __esModule: true,
    default: {
        query: jest.fn()
    }
}));

const mockQuery = pool.query as unknown as jest.Mock;

describe("POST /api/auth/login", () => {
    beforeEach(() => {
        mockQuery.mockReset();
    });

    it("returns 400 and field details for invalid input", async () => {
        const response = await request(app)
            .post("/api/auth/login")
            .send({ email: "not-an-email", password: "" });

        expect(response.status).toBe(400);
        expect(response.body.error).toMatchObject({
            code: "INVALID_REQUEST",
            message: "Invalid request input"
        });
    });

    it("returns 401 for incorrect credentials", async () => {
        mockQuery.mockResolvedValue({ rows: [] });

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: "missing@quickbook.test",
                password: "password"
            });

        expect(response.status).toBe(401);
        expect(response.body.error).toEqual({
            code: "INVALID_CREDENTIALS",
            message: "Invalid email or password"
        });
    });

    it("returns an access token for valid credentials", async () => {
        const passwordHash = await bcrypt.hash("customer123", 10);
        mockQuery.mockResolvedValue({
            rows: [{
                id: 1,
                name: "Demo Customer",
                email: "customer@quickbook.test",
                password_hash: passwordHash,
                role: "CUSTOMER"
            }]
        });

        const response = await request(app)
            .post("/api/auth/login")
            .send({
                email: "customer@quickbook.test",
                password: "customer123"
            });

        expect(response.status).toBe(200);
        expect(response.body.token).toEqual(expect.any(String));
        expect(response.body.user).toEqual({
            id: 1,
            name: "Demo Customer",
            email: "customer@quickbook.test",
            role: "CUSTOMER"
        });
        expect(response.body.user.password_hash).toBeUndefined();
    });

    it("rejects malformed JSON using the shared API error format", async () => {
        const response = await request(app)
            .post("/api/auth/login")
            .set("Content-Type", "application/json")
            .send('{"email":');

        expect(response.status).toBe(400);
        expect(response.body.error).toEqual({
            code: "INVALID_JSON",
            message: "Request body must contain valid JSON"
        });
    });
});

describe("GET /api/auth/me", () => {
    beforeEach(async () => {
        const passwordHash = await bcrypt.hash("customer123", 10);
        mockQuery.mockReset().mockResolvedValue({
            rows: [{
                id: 1,
                name: "Demo Customer",
                email: "customer@quickbook.test",
                password_hash: passwordHash,
                role: "CUSTOMER"
            }]
        });
    });

    describe("API error responses", () => {
        it("returns a consistent 404 response for unknown endpoints", async () => {
            const response = await request(app).get("/api/unknown");

            expect(response.status).toBe(404);
            expect(response.body.error).toEqual({
                code: "NOT_FOUND",
                message: "API endpoint not found"
            });
        });

        it("hides internal details when database access fails", async () => {
            mockQuery.mockRejectedValue(new Error("database credentials leaked"));
            const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);

            const response = await request(app)
                .post("/api/auth/login")
                .send({
                    email: "customer@quickbook.test",
                    password: "customer123"
                });

            consoleError.mockRestore();
            expect(response.status).toBe(500);
            expect(response.body.error).toEqual({
                code: "INTERNAL_SERVER_ERROR",
                message: "An unexpected error occurred"
            });
            expect(JSON.stringify(response.body)).not.toContain("database credentials leaked");
        });
    });

    it("returns 401 without a token using the shared error format", async () => {
        const response = await request(app).get("/api/auth/me");

        expect(response.status).toBe(401);
        expect(response.body.error).toEqual({
            code: "UNAUTHENTICATED",
            message: "Authentication required"
        });
    });

    it("returns the authenticated user from a verified token", async () => {
        const login = await request(app)
            .post("/api/auth/login")
            .send({
                email: "customer@quickbook.test",
                password: "customer123"
            });

        const response = await request(app)
            .get("/api/auth/me")
            .set("Authorization", `Bearer ${login.body.token}`);

        expect(response.status).toBe(200);
        expect(response.body.user).toEqual(login.body.user);
    });
});
