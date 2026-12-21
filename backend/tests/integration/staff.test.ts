import { AuthRepository } from "../../src/auth/authRepository";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app";
import { StaffRepository } from "../../src/staff/staffRepository";
import { bookingEvents } from "../../src/bookings/bookingEvents";
import { setImmediate } from "node:timers/promises";

jest.mock("../../src/config/database", () => ({ __esModule: true, default: {} }));
jest.mock("../../src/staff/staffRepository");
const repository = jest.mocked(StaffRepository.prototype);
const slot = { id: 8, serviceId: 1, serviceName: "Haircut", startTime: new Date("2099-01-01T10:00:00Z"),
    endTime: new Date("2099-01-01T10:30:00Z"), isReserved: false, hasBookings: false };
const input = { serviceId: 1, startTime: slot.startTime.toISOString(), endTime: slot.endTime.toISOString() };
const booking = { id: 9, serviceId: 1, slotId: 8, serviceName: "Haircut", startTime: slot.startTime,
    endTime: slot.endTime, createdAt: new Date(), status: "CONFIRMED" as const, customerId: 7, customerName: "Customer" };
function token(role: "STAFF" | "CUSTOMER" | "ADMIN" = "STAFF") {
    jest.spyOn(AuthRepository.prototype, "findById").mockResolvedValue({
        id: 4, name: "Staff", email: "staff@example.test", role
    });
    return jwt.sign({ sub: 4, name: "Staff", email: "staff@example.test", role }, process.env.JWT_SECRET!);
}
const endpoints = [["get", "/slots"], ["post", "/slots"], ["delete", "/slots/8"],
    ["get", "/bookings"], ["patch", "/bookings/9/status"]] as const;

beforeEach(() => jest.resetAllMocks());
afterEach(() => jest.restoreAllMocks());

describe("FR5 staff API access", () => {
    it.each(endpoints)("requires authentication for %s %s", async (method, url) => {
        await request(app)[method](`/api/staff${url}`).expect(401);
    });
    it.each(["CUSTOMER", "ADMIN"] as const)("rejects the %s role on every staff endpoint", async (role) => {
        for (const [method, url] of endpoints) {
            await request(app)[method](`/api/staff${url}`).auth(token(role), { type: "bearer" }).expect(403);
        }
    });
    it("rejects an invalid token", async () => {
        await request(app).get("/api/staff/slots").auth("invalid", { type: "bearer" }).expect(401);
    });
});

describe("FR5 availability", () => {
    it("lists only the authenticated staff member's slots", async () => {
        repository.findSlots.mockResolvedValue([slot]);
        const response = await request(app).get("/api/staff/slots").auth(token(), { type: "bearer" }).expect(200);
        expect(repository.findSlots).toHaveBeenCalledWith(4);
        expect(response.body.slots[0]).toMatchObject({ id: 8, startTime: input.startTime, hasBookings: false });
    });
    it("creates availability for the token's staff ID", async () => {
        repository.createSlot.mockResolvedValue({ outcome: "created", slot });
        await request(app).post("/api/staff/slots").auth(token(), { type: "bearer" }).send(input).expect(201);
        expect(repository.createSlot).toHaveBeenCalledWith(4, input);
    });
    it.each([
        { ...input, staffId: 99 }, { ...input, serviceId: "1" }, { ...input, serviceId: 2147483648 },
        { ...input, startTime: "2099-01-01T10:00:00" }, { ...input, endTime: input.startTime },
        { ...input, startTime: "2099-02-30T10:00:00Z" }, { ...input, startTime: "2000-01-01T10:00:00Z" }
    ])("rejects invalid availability %j before repository access", async (body) => {
        await request(app).post("/api/staff/slots").auth(token(), { type: "bearer" }).send(body).expect(400);
        expect(repository.createSlot).not.toHaveBeenCalled();
    });
    it.each([
        ["service_not_found", 404], ["invalid_duration", 400], ["overlap", 409], ["past", 400]
    ] as const)("reports %s", async (outcome, status) => {
        repository.createSlot.mockResolvedValue({ outcome });
        await request(app).post("/api/staff/slots").auth(token(), { type: "bearer" }).send(input).expect(status);
    });
    it("removes an unbooked own slot", async () => {
        repository.deleteSlot.mockResolvedValue("deleted");
        await request(app).delete("/api/staff/slots/8").auth(token(), { type: "bearer" }).expect(204);
        expect(repository.deleteSlot).toHaveBeenCalledWith(4, 8);
    });
    it.each([["not_found", 404], ["not_owner", 403], ["has_bookings", 409]] as const)(
        "rejects slot deletion: %s", async (result, status) => {
            repository.deleteSlot.mockResolvedValue(result);
            await request(app).delete("/api/staff/slots/8").auth(token(), { type: "bearer" }).expect(status);
        });
    it.each(["0", "1.5", "2147483648"])("rejects invalid resource ID %s", async (id) => {
        await request(app).delete(`/api/staff/slots/${id}`).auth(token(), { type: "bearer" }).expect(400);
    });
});

describe("FR5 assigned bookings and shared status rules", () => {
    it("lists assigned bookings for the token's staff ID", async () => {
        repository.findBookings.mockResolvedValue([booking]);
        const response = await request(app).get("/api/staff/bookings").auth(token(), { type: "bearer" }).expect(200);
        expect(repository.findBookings).toHaveBeenCalledWith(4);
        expect(response.body.bookings[0]).toMatchObject({ id: 9, customerName: "Customer" });
    });
    it.each([["CONFIRMED", ["PENDING"]], ["COMPLETED", ["CONFIRMED"]]] as const)(
        "uses shared transitions for %s and publishes after success", async (status, allowed) => {
            const updated = { ...booking, status };
            const change = { customerId: 7, booking: updated };
            const listener = jest.fn();
            bookingEvents.on("bookingChanged", listener);
            try {
                repository.updateStatus.mockResolvedValue({ outcome: "updated", booking: updated, change });
                await request(app).patch("/api/staff/bookings/9/status").auth(token(), { type: "bearer" })
                    .send({ status }).expect(200);
                expect(repository.updateStatus).toHaveBeenCalledWith(4, 9, status, [...allowed]);
                await setImmediate();
                expect(listener).toHaveBeenCalledWith(change);
            } finally { bookingEvents.off("bookingChanged", listener); }
        });
    it.each(["PENDING", "CANCELLED", "INVALID"])("rejects unsupported target %s", async (status) => {
        await request(app).patch("/api/staff/bookings/9/status").auth(token(), { type: "bearer" })
            .send({ status }).expect(400);
        expect(repository.updateStatus).not.toHaveBeenCalled();
    });
    it.each([["not_found", 404], ["not_owner", 403], ["invalid_status", 409]] as const)(
        "rejects status change: %s without an event", async (outcome, status) => {
            const listener = jest.fn();
            bookingEvents.on("bookingChanged", listener);
            try {
                repository.updateStatus.mockResolvedValue({ outcome });
                await request(app).patch("/api/staff/bookings/9/status").auth(token(), { type: "bearer" })
                    .send({ status: "CONFIRMED" }).expect(status);
                await setImmediate();
                expect(listener).not.toHaveBeenCalled();
            } finally { bookingEvents.off("bookingChanged", listener); }
        });
});
