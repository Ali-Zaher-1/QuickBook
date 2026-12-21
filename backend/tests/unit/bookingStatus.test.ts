import { canTransitionBooking, allowedSources } from "../../src/bookings/bookingStatus";
import type { BookingStatus } from "../../src/bookings/bookingStatus";

const statuses: BookingStatus[] = ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"];

describe("Booking status transitions", () => {
    it.each([
        ["PENDING", []],
        ["CONFIRMED", ["PENDING"]],
        ["COMPLETED", ["CONFIRMED"]],
        ["CANCELLED", ["PENDING", "CONFIRMED"]]
    ] satisfies [BookingStatus, BookingStatus[]][])("restricts database updates to valid sources for %s", (to, sources) => {
        expect(allowedSources(to)).toEqual(sources);
    });

    it.each([
        ["PENDING", ["CONFIRMED", "CANCELLED"]],
        ["CONFIRMED", ["COMPLETED", "CANCELLED"]],
        ["COMPLETED", []],
        ["CANCELLED", []]
    ] satisfies [BookingStatus, BookingStatus[]][])("allows only the specified transitions from %s", (from, targets) => {
        expect(statuses.filter((to) => canTransitionBooking(from, to))).toEqual(targets);
    });
});
