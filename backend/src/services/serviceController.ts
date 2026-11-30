import type {
    Request,
    Response,
    NextFunction
} from "express";

import type { ServiceService } from "./serviceService";
import { availabilityRequestSchema } from "./serviceSchemas";

export class ServiceController {

    constructor(
        private readonly service: ServiceService
    ) {}

    async getServices(
        _req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> {
        try {
            const services =
                await this.service.getActiveServices();

            res.status(200).json({ services });
        } catch (error) {
            next(error);
        }
    }

    async getAvailableSlots(
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> {
        try {
            const { serviceId, date } =
                availabilityRequestSchema.parse({
                    serviceId: req.params.id,
                    date: req.query.date
                });

            const slots =
                await this.service.getAvailableSlots(
                    serviceId,
                    date
                );

            res.status(200).json({ slots });
        } catch (error) {
            next(error);
        }
    }
}
