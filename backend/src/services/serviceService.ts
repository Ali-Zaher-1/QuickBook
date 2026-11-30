import type {
    ServiceDto,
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
}
