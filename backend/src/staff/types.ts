import type { Booking, BookingChanged } from "../bookings/types";
import type { BookingStatus } from "../bookings/bookingStatus";

export interface SlotInput {
    serviceId: number;
    startTime: string;
    endTime: string;
}

export interface StaffSlot {
    id: number;
    serviceId: number;
    serviceName: string;
    startTime: Date;
    endTime: Date;
    isReserved: boolean;
    hasBookings: boolean;
}

export interface AssignedBooking extends Booking {
    customerId: number;
    customerName: string;
}

export type CreateSlotResult =
    | { outcome: "created"; slot: StaffSlot }
    | { outcome: "service_not_found" | "invalid_duration" | "overlap" | "past" };

export type DeleteSlotResult = "deleted" | "not_found" | "not_owner" | "has_bookings";

export type StatusResult =
    | { outcome: "updated"; change: BookingChanged; booking: AssignedBooking }
    | { outcome: "not_found" | "not_owner" | "invalid_status" };

export interface StaffStore {
    findSlots(staffId: number): Promise<StaffSlot[]>;
    createSlot(staffId: number, input: SlotInput): Promise<CreateSlotResult>;
    deleteSlot(staffId: number, id: number): Promise<DeleteSlotResult>;
    findBookings(staffId: number): Promise<AssignedBooking[]>;
    updateStatus(staffId: number, id: number, status: BookingStatus,
        allowedFrom: readonly BookingStatus[]): Promise<StatusResult>;
}
