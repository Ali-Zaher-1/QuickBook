import type { BookingStatus } from "./bookingStatus";

export interface BookingSelection {
    serviceId: number;
    slotId: number;
}

export interface Booking extends BookingSelection {
    id: number;
    serviceName: string;
    startTime: Date;
    endTime: Date;
    status: BookingStatus;
    createdAt: Date;
}

export interface BookingChanged {
    customerId: number;
    booking: Booking;
}

export type CancellationResult =
    | { outcome: "not_found" | "not_owner" | "invalid_status" }
    | { outcome: "cancelled"; booking: Booking };

export interface BookingDetails extends Booking {
    customerId: number;
    customerName: string;
    staffId: number;
    staffName: string;
}

export interface BookingStore {
    findById(id: number): Promise<BookingDetails | null>;
    findAll(): Promise<BookingDetails[]>;
    create(customerId: number, selection: BookingSelection): Promise<Booking | null>;
    findByCustomer(customerId: number): Promise<Booking[]>;
    cancel(id: number, customerId: number, allowedStatuses: readonly BookingStatus[]): Promise<CancellationResult>;
}
