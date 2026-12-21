import { Router } from "express";
import type { Request, RequestHandler } from "express";
import { z } from "zod";
import { requireRole } from "../auth/authMiddleware";
import { ApiError } from "../common/apiError";
import { validateBody } from "../common/validation";
import type { BookingService } from "./bookingService";

const databaseId = z.number().int().min(1).max(2147483647);
const bookingId = z.string().regex(/^\d+$/).transform(Number).pipe(databaseId);
const bookingSelection = z.strictObject({
    serviceId: databaseId,
    slotId: databaseId
});

function getCustomerId(req: Request): number {
    if (!req.auth) {
        throw new ApiError(401, "UNAUTHENTICATED", "Authentication required");
    }
    return req.auth.sub;
}

export function createBookingRouter(service: BookingService, authenticate: RequestHandler): Router {
    const router = Router();
    router.use(authenticate);
    const customer = requireRole("CUSTOMER");

    router.post("/", customer, async (req, res) => {
        const selection = validateBody(bookingSelection, req.body);
        const booking = await service.create(getCustomerId(req), selection);
        res.status(201).json({ booking });
    });

    router.get("/me", customer, async (req, res) => {
        const bookings = await service.getMyBookings(getCustomerId(req));
        res.json({ bookings });
    });

    // Keep the literal /me route before the parameterized booking route.
    router.get("/:id", requireRole("CUSTOMER", "STAFF", "ADMIN"), async (req, res) => {
        if (!req.auth) throw new ApiError(401, "UNAUTHENTICATED", "Authentication required");
        res.json({ booking: await service.getBooking(bookingId.parse(req.params.id), req.auth) });
    });

    router.patch("/:id/cancel", customer, async (req, res) => {
        const id = bookingId.parse(req.params.id);
        const booking = await service.cancel(id, getCustomerId(req));
        res.json({ booking });
    });

    return router;
}
