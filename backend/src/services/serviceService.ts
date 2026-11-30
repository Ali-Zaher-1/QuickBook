
import { ApiError } from "../common/apiError";

import type {
    ServiceDto,
    AvailabilitySlotDto,
    ServiceRepositoryContract
} from "./types";

export class ServiceService {

    constructor(
        private readonly repository: ServiceRepositoryContract
    ) {}

    async getActiveServices(): Promise<ServiceDto[]> {
        const services =
            await this.repository.findActiveServices();

        return services.map((service) => ({
            id: service.id,
            name: service.name,
            description: service.description,
            durationMinutes: service.duration_minutes,
            price: Number(service.price)
        }));
    }

    async getAvailableSlots(
        serviceId: number,
        date: string
    ): Promise<AvailabilitySlotDto[]> {
        const service =
            await this.repository.findServiceById(serviceId);

        if (!service || !service.is_active) {
            throw new ApiError(
                404,
                "SERVICE_NOT_FOUND",
                "Service not found or inactive"
            );
        }

        const slots =
            await this.repository.findAvailableSlots(
                serviceId,
                date
            );

        return slots.map((slot) => ({
            id: slot.id,
            serviceId: slot.service_id,
            startTime: slot.start_time.toISOString(),
            endTime: slot.end_time.toISOString()
        }));
    }
}
