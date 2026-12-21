import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app";
import pool from "../../src/config/database";
import type { UserRole } from "../../src/auth/types";

jest.mock("../../src/config/database", () => ({
    __esModule: true,
    default: {
        query: jest.fn()
    }
}));

const mockQuery = pool.query as unknown as jest.Mock;
const secret = process.env.JWT_SECRET ?? "";
const users = [
    { id: 1, name: "Customer", email: "customer@quickbook.test", role: "CUSTOMER" as const },
    { id: 2, name: "Staff", email: "staff@quickbook.test", role: "STAFF" as const },
    { id: 3, name: "Admin", email: "admin@quickbook.test", role: "ADMIN" as const }
];

function tokenFor(id: number, role: UserRole = users[id - 1]?.role ?? "CUSTOMER"): string {
    const user = users[id - 1];
    return jwt.sign({
        sub: id,
        name: user?.name ?? "Unknown",
        email: user?.email ?? "unknown@quickbook.test",
        role
    }, secret);
}

const booking = {
    id: 10,
    customer_id: 1,
    customer_name: "Customer",
    slot_id: 20,
    service_id: 3,
    service_name: "Haircut",
    staff_id: 2,
    staff_name: "Staff",
    start_time: new Date("2026-12-20T10:00:00Z"),
    end_time: new Date("2026-12-20T10:30:00Z"),
    status: "CONFIRMED",
    created_at: new Date("2026-12-01T10:00:00Z")
};

describe("production authorization routes", () => {
    beforeEach(() => {
        mockQuery.mockReset();
        mockQuery.mockImplementation(async (query: string, values?: number[]) => {
            if (query.includes("FROM users") && query.includes("WHERE id = $1")) {
                return { rows: users.filter((user) => user.id === values?.[0]) };
            }
            if (query.includes("FROM users") && query.includes("ORDER BY id")) {
                return { rows: users };
            }
            if (query.includes("WHERE b.customer_id = $1")) {
                return { rows: [booking] };
            }
            if (query.includes("WHERE s.staff_id = $1")) {
                return { rows: [booking] };
            }
            if (query.includes("WHERE b.id = $1")) {
                return { rows: [{ ...booking, customer_id: 99 }] };
            }
            if (query.includes("FROM bookings b")) {
                return { rows: [booking] };
            }
            return { rows: [] };
        });
    });

    it.each([
        ["missing", undefined],
        ["invalid", "not-a-jwt"],
        ["expired", jwt.sign({
            sub: 1,
            name: "Customer",
            email: "customer@quickbook.test",
            role: "CUSTOMER"
        }, secret, { expiresIn: -1 })]
    ])("returns 401 for a %s token", async (_kind, token) => {
        const testRequest = request(app).get("/api/bookings/me");
        const response = token
            ? await testRequest.set("Authorization", `Bearer ${token}`)
            : await testRequest;

        expect(response.status).toBe(401);
        expect(response.body.error.code).toMatch(/UNAUTHENTICATED|INVALID_TOKEN/);
        expect(mockQuery).not.toHaveBeenCalled();
    });

    it("revokes a valid token when its account no longer exists", async () => {
        mockQuery.mockResolvedValue({ rows: [] });
        const response = await request(app)
            .get("/api/bookings/me")
            .set("Authorization", `Bearer ${tokenFor(1)}`);

        expect(response.status).toBe(401);
        expect(response.body.error.code).toBe("INVALID_TOKEN");
    });

    it("returns 403 when a customer requests the staff booking list", async () => {
        const response = await request(app)
            .get("/api/staff/bookings")
            .set("Authorization", `Bearer ${tokenFor(1)}`);

        expect(response.status).toBe(403);
        expect(response.body.error.code).toBe("FORBIDDEN");
        expect(mockQuery).toHaveBeenCalledTimes(1);
    });

    it("returns only bookings selected for the authenticated customer", async () => {
        const response = await request(app)
            .get("/api/bookings/me")
            .set("Authorization", `Bearer ${tokenFor(1)}`);

        expect(response.status).toBe(200);
        expect(response.body.bookings).toHaveLength(1);
        expect(response.body.bookings[0]).toMatchObject({
            id: booking.id,
            serviceId: 3,
            serviceName: "Haircut"
        });
        expect(mockQuery.mock.calls[1][0]).toContain("WHERE b.customer_id = $1");
        expect(mockQuery.mock.calls[1][1]).toEqual([1]);
    });

    it("returns 403 when a customer requests another customer's booking", async () => {
        const response = await request(app)
            .get("/api/bookings/10")
            .set("Authorization", `Bearer ${tokenFor(1)}`);

        expect(response.status).toBe(403);
        expect(response.body.error.code).toBe("FORBIDDEN");
    });

    it("allows Admin to access any individual booking", async () => {
        const response = await request(app)
            .get("/api/bookings/10")
            .set("Authorization", `Bearer ${tokenFor(3)}`);

        expect(response.status).toBe(200);
        expect(response.body.booking.id).toBe(10);
    });

    it("limits the staff booking list to the authenticated staff member", async () => {
        const response = await request(app)
            .get("/api/staff/bookings")
            .set("Authorization", `Bearer ${tokenFor(2)}`);

        expect(response.status).toBe(200);
        expect(mockQuery.mock.calls[1][0]).toContain("WHERE s.staff_id = $1");
        expect(mockQuery.mock.calls[1][1]).toEqual([2]);
    });

    it("allows Admin to list bookings while rejecting non-Admin users", async () => {
        const forbidden = await request(app)
            .get("/api/admin/bookings")
            .set("Authorization", `Bearer ${tokenFor(2)}`);
        expect(forbidden.status).toBe(403);

        mockQuery.mockClear();
        const allowed = await request(app)
            .get("/api/admin/bookings")
            .set("Authorization", `Bearer ${tokenFor(3)}`);

        expect(allowed.status).toBe(200);
        expect(allowed.body.bookings).toHaveLength(1);
        expect(mockQuery.mock.calls[1][0]).toContain("FROM bookings b");
    });

    it.each(["not-an-id", "0", "1.5", "2147483648"])("rejects invalid booking ID %s", async (id) => {
        const response = await request(app)
            .get(`/api/bookings/${id}`)
            .set("Authorization", `Bearer ${tokenFor(1)}`);

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe("INVALID_REQUEST");
    });

    it("allows Admin user listing without exposing password hashes", async () => {
        const response = await request(app)
            .get("/api/admin/users")
            .set("Authorization", `Bearer ${tokenFor(3)}`);

        expect(response.status).toBe(200);
        expect(response.body.users).toHaveLength(3);
        expect(response.body.users[0].password_hash).toBeUndefined();
        expect(mockQuery.mock.calls[1][0]).not.toContain("password_hash");
    });

    it("uses the current database role instead of a stale JWT role", async () => {
        const staleAdminToken = tokenFor(1, "ADMIN");
        const response = await request(app)
            .get("/api/admin/users")
            .set("Authorization", `Bearer ${staleAdminToken}`);

        expect(response.status).toBe(403);
        expect(mockQuery).toHaveBeenCalledTimes(1);
    });
});
