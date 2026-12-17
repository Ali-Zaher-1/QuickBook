import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { validateParams } from "../common/validation";
import type { BookingService } from "./bookingService";

const bookingIdSchema = z.object({
    id: z.coerce.number().int().positive()
});

export class BookingController {
    constructor(private readonly service: BookingService) {}

    async getCustomerBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const user = req.auth;
            if (!user) {
                next(new Error("Authentication middleware did not attach user claims"));
                return;
            }
            const bookings = await this.service.getBookingsForCustomer(user.sub);
            res.status(200).json({ bookings });
        } catch (error) {
            next(error);
        }
    }

    async getStaffBookings(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const user = req.auth;
            if (!user) {
                next(new Error("Authentication middleware did not attach user claims"));
                return;
            }
            const bookings = await this.service.getBookingsForStaff(user.sub);
            res.status(200).json({ bookings });
        } catch (error) {
            next(error);
        }
    }

    async getAllBookings(_req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const bookings = await this.service.getAllBookings();
            res.status(200).json({ bookings });
        } catch (error) {
            next(error);
        }
    }

    async getBooking(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const { id } = validateParams(bookingIdSchema, req.params);
            const user = req.auth;
            if (!user) {
                next(new Error("Authentication middleware did not attach user claims"));
                return;
            }
            const booking = await this.service.getBooking(id, user);
            res.status(200).json({ booking });
        } catch (error) {
            next(error);
        }
    }
}
