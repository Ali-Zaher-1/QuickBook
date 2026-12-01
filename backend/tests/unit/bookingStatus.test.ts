import { canTransitionBooking } from "../../src/bookings/bookingStatus";
import type { BookingStatus } from "../../src/bookings/bookingStatus";

const statuses: BookingStatus[] = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"];

describe("Booking status transitions", () => {
    it.each([
        ["PENDING", ["CONFIRMED", "CANCELLED"]],
        ["CONFIRMED", ["COMPLETED", "CANCELLED"]],
        ["COMPLETED", []],
        ["CANCELLED", []]
    ] satisfies [BookingStatus, BookingStatus[]][])("allows only the specified transitions from %s", (from, targets) => {
        expect(statuses.filter((to) => canTransitionBooking(from, to))).toEqual(targets);
    });
});
