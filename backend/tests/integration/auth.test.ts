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
        expect(response.body.error).toBe("Invalid login input");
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
        expect(response.body).toEqual({
            error: "Invalid email or password"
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
    });
});
