/**
 * FR3 - Availability
 * User Story: US01
 *
 * Test-first development for
 * GET /api/services/:id/slots?date=...
 *
 * M3 additions:
 * - Boundary Value Analysis (BVA)
 * - Leap year validation
 *
 * AI assistance: ChatGPT assisted in drafting these tests.
 */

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

const activeService = {
    id: 1,
    is_active: true
};

const availableSlots = [
    {
        id: 10,
        service_id: 1,
        start_time: new Date("2026-12-10T08:00:00.000Z"),
        end_time: new Date("2026-12-10T08:30:00.000Z")
    },
    {
        id: 14,
        service_id: 1,
        start_time: new Date("2026-12-10T10:00:00.000Z"),
        end_time: new Date("2026-12-10T10:30:00.000Z")
    },
    {
        id: 15,
        service_id: 1,
        start_time: new Date("2026-12-10T10:30:00.000Z"),
        end_time: new Date("2026-12-10T11:00:00.000Z")
    }
];

describe("GET /api/services/:id/slots - FR3", () => {
    beforeEach(() => {
        mockQuery.mockReset();
    });

    it("FR3-T01: returns available slots for a service and date", async () => {
        // Arrange
        mockQuery
            .mockResolvedValueOnce({
                rows: [activeService]
            })
            .mockResolvedValueOnce({
                rows: availableSlots
            });

        // Act
        const response = await request(app)
            .get("/api/services/1/slots?date=2026-12-10");

        // Assert
        expect(response.status).toBe(200);
        expect(response.body.slots).toHaveLength(3);

        expect(
            response.body.slots.map(
                (slot: { id: number }) => slot.id
            )
        ).toEqual([10, 14, 15]);
    });

    it("FR3-T02: returns the correct slot details", async () => {
        // Arrange
        mockQuery
            .mockResolvedValueOnce({
                rows: [activeService]
            })
            .mockResolvedValueOnce({
                rows: [availableSlots[0]]
            });

        // Act
        const response = await request(app)
            .get("/api/services/1/slots?date=2026-12-10");

        // Assert
        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            slots: [
                {
                    id: 10,
                    serviceId: 1,
                    startTime: "2026-12-10T08:00:00.000Z",
                    endTime: "2026-12-10T08:30:00.000Z"
                }
            ]
        });
    });

    it("FR3-T03: returns an empty list when no slots are available", async () => {
        // Arrange
        mockQuery
            .mockResolvedValueOnce({
                rows: [activeService]
            })
            .mockResolvedValueOnce({
                rows: []
            });

        // Act
        const response = await request(app)
            .get("/api/services/1/slots?date=2026-12-10");

        // Assert
        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            slots: []
        });
    });

    it("FR3-T04: returns 404 when the service does not exist", async () => {
        // Arrange
        mockQuery.mockResolvedValueOnce({
            rows: []
        });

        // Act
        const response = await request(app)
            .get("/api/services/999/slots?date=2026-12-10");

        // Assert
        expect(response.status).toBe(404);

        expect(response.body.error.code)
            .toBe("SERVICE_NOT_FOUND");
    });

    it("FR3-T05: returns 404 when the service is inactive", async () => {
        // Arrange
        mockQuery.mockResolvedValueOnce({
            rows: [
                {
                    id: 3,
                    is_active: false
                }
            ]
        });

        // Act
        const response = await request(app)
            .get("/api/services/3/slots?date=2026-12-10");

        // Assert
        expect(response.status).toBe(404);

        expect(response.body.error.code)
            .toBe("SERVICE_NOT_FOUND");
    });

    // Equivalence Partitioning and Boundary Value Analysis
    // Traceability: US01, FR3, NFR5

    it.each([
        "abc",
        "0",
        "-1",
        "1.5",
        "2147483648"
    ])("FR3-T06: rejects invalid service ID %s", async (id) => {
        // Act
        const response = await request(app)
            .get(`/api/services/${id}/slots?date=2026-12-10`);

        // Assert
        expect(response.status).toBe(400);

        expect(response.body.error.code)
            .toBe("INVALID_REQUEST");

        expect(mockQuery).not.toHaveBeenCalled();
    });

    // Invalid calendar dates and leap year validation
    // Traceability: US01, FR3, NFR5

    it.each([
        "10-12-2026",
        "2026-02-30",
        "2026-13-01",
        "2026-12-32",
        "0000-01-01",
        "2027-02-29"
    ])("FR3-T07: rejects invalid date %s", async (date) => {
        // Act
        const response = await request(app)
            .get(`/api/services/1/slots?date=${date}`);

        // Assert
        expect(response.status).toBe(400);

        expect(response.body.error.code)
            .toBe("INVALID_REQUEST");

        expect(mockQuery).not.toHaveBeenCalled();
    });

    it("FR3-T08: rejects a missing date", async () => {
        // Act
        const response = await request(app)
            .get("/api/services/1/slots");

        // Assert
        expect(response.status).toBe(400);

        expect(response.body.error.code)
            .toBe("INVALID_REQUEST");

        expect(mockQuery).not.toHaveBeenCalled();
    });

    it("FR3-T09: returns a consistent error when database access fails", async () => {
        // Arrange
        mockQuery
            .mockResolvedValueOnce({
                rows: [activeService]
            })
            .mockRejectedValueOnce(
                new Error("Database connection failed")
            );

        const consoleError = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);

        try {
            // Act
            const response = await request(app)
                .get("/api/services/1/slots?date=2026-12-10");

            // Assert
            expect(response.status).toBe(500);

            expect(response.body).toEqual({
                error: {
                    code: "INTERNAL_SERVER_ERROR",
                    message: "An unexpected error occurred"
                }
            });
        } finally {
            consoleError.mockRestore();
        }
    });

    // Boundary Value Analysis - Service ID
    // Traceability: US01, FR3, NFR5

    it.each([
        "1",
        "2147483647"
    ])("FR3-T10: accepts valid boundary service ID %s", async (id) => {
        // Arrange
        mockQuery
            .mockResolvedValueOnce({
                rows: [
                    {
                        id: Number(id),
                        is_active: true
                    }
                ]
            })
            .mockResolvedValueOnce({
                rows: []
            });

        // Act
        const response = await request(app)
            .get(`/api/services/${id}/slots?date=2026-12-10`);

        // Assert
        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            slots: []
        });
    });

    // M3 - Boundary Value Analysis (BVA)
    // Minimum year, maximum year and valid leap year
    // Traceability: US01, FR3, NFR5

    it.each([
        "0001-01-01",
        "9999-12-31",
        "2028-02-29"
    ])(
        "FR3-T11: accepts valid calendar boundary date %s",
        async (date) => {
            // Arrange
            mockQuery
                .mockResolvedValueOnce({
                    rows: [activeService]
                })
                .mockResolvedValueOnce({
                    rows: []
                });

            // Act
            const response = await request(app)
                .get(`/api/services/1/slots?date=${date}`);

            // Assert
            expect(response.status).toBe(200);

            expect(response.body).toEqual({
                slots: []
            });

            expect(mockQuery).toHaveBeenCalledTimes(2);
        }
    );
});