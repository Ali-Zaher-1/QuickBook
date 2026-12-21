/**
 * FR2 and FR3 - Service business logic unit tests.
 *
 * Traceability: FR2, FR3, US01
 *
 * Tests ServiceService independently using a fake
 * implementation of ServiceRepositoryContract.
 *
 * AI assistance: ChatGPT assisted in drafting these tests.
 */

import { ServiceService } from "../../src/services/serviceService";

import type {
    ServiceRepositoryContract
} from "../../src/services/types";

describe("ServiceService - FR2 and FR3", () => {

    let repository: jest.Mocked<ServiceRepositoryContract>;
    let service: ServiceService;

    beforeEach(() => {
        repository = {
            findActiveServices: jest.fn(),
            findServiceById: jest.fn(),
            findAvailableSlots: jest.fn()
        };

        service = new ServiceService(repository);
    });

    it("UNIT-FR2-01: converts service records into DTOs", async () => {
        // Arrange
        repository.findActiveServices.mockResolvedValue([
            {
                id: 1,
                name: "Haircut",
                description: "Standard haircut",
                duration_minutes: 30,
                price: "15.00"
            }
        ]);

        // Act
        const result = await service.getActiveServices();

        // Assert
        expect(result).toEqual([
            {
                id: 1,
                name: "Haircut",
                description: "Standard haircut",
                durationMinutes: 30,
                price: 15
            }
        ]);

        expect(repository.findActiveServices)
            .toHaveBeenCalledTimes(1);
    });

    it("UNIT-FR3-01: rejects a nonexistent service before querying slots", async () => {
        // Arrange
        repository.findServiceById.mockResolvedValue(null);

        // Act and Assert
        await expect(
            service.getAvailableSlots(999, "2026-12-10")
        ).rejects.toMatchObject({
            statusCode: 404,
            code: "SERVICE_NOT_FOUND"
        });

        expect(repository.findAvailableSlots)
            .not.toHaveBeenCalled();
    });

    it("UNIT-FR3-02: rejects an inactive service before querying slots", async () => {
        // Arrange
        repository.findServiceById.mockResolvedValue({
            id: 3,
            is_active: false
        });

        // Act and Assert
        await expect(
            service.getAvailableSlots(3, "2026-12-10")
        ).rejects.toMatchObject({
            statusCode: 404,
            code: "SERVICE_NOT_FOUND"
        });

        expect(repository.findAvailableSlots)
            .not.toHaveBeenCalled();
    });

    it("UNIT-FR3-03: forwards the correct service ID and date", async () => {
        // Arrange
        repository.findServiceById.mockResolvedValue({
            id: 1,
            is_active: true
        });

        repository.findAvailableSlots.mockResolvedValue([]);

        // Act
        await service.getAvailableSlots(1, "2026-12-10");

        // Assert
        expect(repository.findServiceById)
            .toHaveBeenCalledTimes(1);

        expect(repository.findServiceById)
            .toHaveBeenCalledWith(1);

        expect(repository.findAvailableSlots)
            .toHaveBeenCalledTimes(1);

        expect(repository.findAvailableSlots)
            .toHaveBeenCalledWith(1, "2026-12-10");
    });

    it("UNIT-FR3-04: converts slot timestamps into ISO response strings", async () => {
        // Arrange
        repository.findServiceById.mockResolvedValue({
            id: 1,
            is_active: true
        });

        repository.findAvailableSlots.mockResolvedValue([
            {
                id: 10,
                service_id: 1,
                start_time: new Date("2026-12-10T08:00:00.000Z"),
                end_time: new Date("2026-12-10T08:30:00.000Z")
            }
        ]);

        // Act
        const result = await service.getAvailableSlots(
            1,
            "2026-12-10"
        );

        // Assert
        expect(result).toEqual([
            {
                id: 10,
                serviceId: 1,
                startTime: "2026-12-10T08:00:00.000Z",
                endTime: "2026-12-10T08:30:00.000Z"
            }
        ]);
    });
});
