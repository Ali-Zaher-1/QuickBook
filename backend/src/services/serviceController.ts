import type {
    Request,
    Response,
    NextFunction
} from "express";

import type { ServiceService } from "./serviceService";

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
}
