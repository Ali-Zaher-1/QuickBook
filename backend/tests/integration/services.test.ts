/**
 * FR2 - Services
 * User Story: US01
 *
 * Test-first development for GET /api/services.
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

const activeServices = [
    {
        id: 1,
        name: "Haircut",
        description: "Standard haircut",
        duration_minutes: 30,
        price: "15.00"
    },
    {
        id: 2,
        name: "Beard Trim",
        description: "Professional beard trimming",
        duration_minutes: 15,
        price: "8.00"
    }
];

describe("GET /api/services - FR2", () => {
    beforeEach(() => {
        mockQuery.mockReset();
    });

    it("FR2-T01: returns active services successfully", async () => {
        // Arrange
        mockQuery.mockResolvedValue({
            rows: activeServices
        });

        // Act
        const response = await request(app)
            .get("/api/services");

        // Assert
        expect(response.status).toBe(200);
        expect(response.body.services).toHaveLength(2);

        expect(
            response.body.services.map(
                (service: { id: number }) => service.id
            )
        ).toEqual([1, 2]);
    });

    it("FR2-T02: returns the correct service details", async () => {
        // Arrange
        mockQuery.mockResolvedValue({
            rows: [activeServices[0]]
        });

        // Act
        const response = await request(app)
            .get("/api/services");

        // Assert
        expect(response.status).toBe(200);

        expect(response.body).toEqual({
            services: [
                {
                    id: 1,
                    name: "Haircut",
                    description: "Standard haircut",
                    durationMinutes: 30,
                    price: 15
                }
            ]
        });
    });

    it("FR2-T03: returns an empty list when no active services exist", async () => {
        // Arrange
        mockQuery.mockResolvedValue({
            rows: []
        });

        // Act
        const response = await request(app)
            .get("/api/services");

        // Assert
        expect(response.status).toBe(200);
        expect(response.body).toEqual({
            services: []
        });
    });

    it("FR2-T04: returns a consistent error when database access fails", async () => {
        // Arrange
        mockQuery.mockRejectedValue(
            new Error("Database connection failed")
        );

        const consoleError = jest
            .spyOn(console, "error")
            .mockImplementation(() => undefined);

        try {
            // Act
            const response = await request(app)
                .get("/api/services");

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
});
