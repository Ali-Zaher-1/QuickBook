import type { AuthClaims } from "../auth/types";
import { ApiError } from "../common/apiError";
import { cancellableBookingStatuses } from "./bookingStatus";
import type { Booking, BookingDetails, BookingChanged, BookingSelection, BookingStore } from "./types";

export class BookingService {
    constructor(
        private readonly repository: BookingStore,
        private readonly publishChange: (change: BookingChanged) => void
    ) {}

    getAllBookings(): Promise<BookingDetails[]> {
        return this.repository.findAll();
    }

    async getBooking(id: number, user: AuthClaims): Promise<BookingDetails> {
        const booking = await this.repository.findById(id);
        if (!booking) throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking not found");
        const canAccess = user.role === "ADMIN"
            || (user.role === "CUSTOMER" && booking.customerId === user.sub)
            || (user.role === "STAFF" && booking.staffId === user.sub);
        if (!canAccess) throw new ApiError(403, "FORBIDDEN", "Forbidden: booking access denied");
        return booking;
    }

    async create(customerId: number, selection: BookingSelection): Promise<Booking> {
        const booking = await this.repository.create(customerId, selection);
        if (!booking) {
            throw new ApiError(409, "SLOT_UNAVAILABLE", "This appointment slot is no longer available");
        }

        this.publishChange({ customerId, booking });
        return booking;
    }

    getMyBookings(customerId: number): Promise<Booking[]> {
        return this.repository.findByCustomer(customerId);
    }

    async cancel(id: number, customerId: number): Promise<Booking> {
        const result = await this.repository.cancel(id, customerId, cancellableBookingStatuses);
        switch (result.outcome) {
            case "not_found":
                throw new ApiError(404, "BOOKING_NOT_FOUND", "Booking not found");
            case "not_owner":
                throw new ApiError(403, "FORBIDDEN", "Only the booking owner can cancel this appointment");
            case "invalid_status":
                throw new ApiError(409, "INVALID_BOOKING_STATUS", "Only pending or confirmed bookings can be cancelled");
            case "cancelled":
                this.publishChange({ customerId, booking: result.booking });
                return result.booking;
        }
    }
}
