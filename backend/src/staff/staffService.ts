import { ApiError } from "../common/apiError";
import { canTransitionBooking } from "../bookings/bookingStatus";
import type { BookingStatus } from "../bookings/bookingStatus";
import type { BookingChanged } from "../bookings/types";
import type { AssignedBooking, SlotInput, StaffSlot, StaffStore } from "./types";

export class StaffService {
    constructor(
        private readonly repository: StaffStore,
        private readonly publishChange: (change: BookingChanged) => void
    ) {}

    getSlots(staffId: number): Promise<StaffSlot[]> {
        return this.repository.findSlots(staffId);
    }

    async createSlot(staffId: number, input: SlotInput): Promise<StaffSlot> {
        if (Date.parse(input.startTime) <= Date.now()) {
            throw new ApiError(400, "INVALID_SLOT_TIME", "Availability must start in the future");
        }
        const result = await this.repository.createSlot(staffId, input);
        switch (result.outcome) {
            case "created": return result.slot;
            case "service_not_found":
                throw new ApiError(404, "SERVICE_NOT_FOUND", "Active service not found");
            case "invalid_duration":
                throw new ApiError(400, "INVALID_SLOT_DURATION", "Slot length must match the service duration");
            case "overlap":
                throw new ApiError(409, "SLOT_OVERLAP", "This time overlaps your existing availability");
            case "past":
                throw new ApiError(400, "INVALID_SLOT_TIME", "Availability must start in the future");
        }
    }

    async deleteSlot(staffId: number, id: number): Promise<void> {
        const result = await this.repository.deleteSlot(staffId, id);
        switch (result) {
            case "deleted": return;
            case "not_found": throw new ApiError(404, "SLOT_NOT_FOUND", "Availability slot not found");
            case "not_owner": throw new ApiError(403, "FORBIDDEN", "You can only remove your own availability");
            case "has_bookings":
                throw new ApiError(409, "SLOT_HAS_BOOKINGS", "Slots with booking history cannot be removed");
        }
    }

    getBookings(staffId: number): Promise<AssignedBooking[]> {
        return this.repository.findBookings(staffId);
    }

    async updateStatus(staffId: number, id: number, status: "CONFIRMED" | "COMPLETED"): Promise<AssignedBooking> {
        const statuses: BookingStatus[] = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"];
        const allowedFrom = statuses.filter((from) => canTransitionBooking(from, status));
        const result = await this.repository.updateStatus(staffId, id, status, allowedFrom);
        switch (result.outcome) {
            case "not_found": throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking not found");
            case "not_owner": throw new ApiError(403, "FORBIDDEN", "This booking is assigned to another staff member");
            case "invalid_status": throw new ApiError(409, "INVALID_BOOKING_STATUS", "This booking status change is not allowed");
            case "updated":
                this.publishChange(result.change);
                return result.booking;
        }
    }
}
