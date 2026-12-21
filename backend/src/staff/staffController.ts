import { Router } from "express";
import type { Request, RequestHandler } from "express";
import { requireRole } from "../auth/authMiddleware";
import { ApiError } from "../common/apiError";
import { validateBody } from "../common/validation";
import { slotInputSchema, staffResourceId, staffStatusSchema } from "./staffSchemas";
import type { StaffService } from "./staffService";

function staffId(req: Request): number {
    if (!req.auth) throw new ApiError(401, "UNAUTHENTICATED", "Authentication required");
    return req.auth.sub;
}

export function createStaffRouter(service: StaffService, authenticate: RequestHandler): Router {
    const router = Router();
    router.use(authenticate, requireRole("STAFF"));
    router.get("/slots", async (req, res) => {
        res.json({ slots: await service.getSlots(staffId(req)) });
    });
    router.post("/slots", async (req, res) => {
        const input = validateBody(slotInputSchema, req.body);
        res.status(201).json({ slot: await service.createSlot(staffId(req), input) });
    });
    router.delete("/slots/:id", async (req, res) => {
        await service.deleteSlot(staffId(req), staffResourceId.parse(req.params.id));
        res.sendStatus(204);
    });
    router.get("/bookings", async (req, res) => {
        res.json({ bookings: await service.getBookings(staffId(req)) });
    });
    router.patch("/bookings/:id/status", async (req, res) => {
        const { status } = validateBody(staffStatusSchema, req.body);
        const booking = await service.updateStatus(staffId(req), staffResourceId.parse(req.params.id), status);
        res.json({ booking });
    });
    return router;
}
