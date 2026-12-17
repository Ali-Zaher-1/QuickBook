import type { AuthClaims } from "../auth/types";
import { ApiError } from "../common/apiError";
import type { BookingRepository } from "./bookingRepository";
import type { BookingDto, BookingRecord } from "./types";

export class BookingService {
    constructor(private readonly repository: BookingRepository) {}

    async getBookingsForCustomer(customerId: number): Promise<BookingDto[]> {
        return this.toDtos(await this.repository.findForCustomer(customerId));
    }

    async getBookingsForStaff(staffId: number): Promise<BookingDto[]> {
        return this.toDtos(await this.repository.findForStaff(staffId));
    }

    async getAllBookings(): Promise<BookingDto[]> {
        return this.toDtos(await this.repository.findAll());
    }

    async getBooking(id: number, user: AuthClaims): Promise<BookingDto> {
        const booking = await this.repository.findById(id);
        if (!booking) {
            throw new ApiError(404, "NOT_FOUND", "Booking not found");
        }

        const canAccess = user.role === "ADMIN"
            || (user.role === "CUSTOMER" && booking.customer_id === user.sub)
            || (user.role === "STAFF" && booking.staff_id === user.sub);
        if (!canAccess) {
            throw new ApiError(403, "FORBIDDEN", "Forbidden: booking access denied");
        }

        return this.toDto(booking);
    }

    private toDtos(bookings: BookingRecord[]): BookingDto[] {
        return bookings.map((booking) => this.toDto(booking));
    }

    private toDto(booking: BookingRecord): BookingDto {
        return {
            id: booking.id,
            customerId: booking.customer_id,
            customerName: booking.customer_name,
            slotId: booking.slot_id,
            serviceName: booking.service_name,
            staffId: booking.staff_id,
            staffName: booking.staff_name,
            startTime: booking.start_time,
            endTime: booking.end_time,
            status: booking.status,
            createdAt: booking.created_at
        };
    }
}
