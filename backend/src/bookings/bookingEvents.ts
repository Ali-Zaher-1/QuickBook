import { EventEmitter } from "node:events";
import type { BookingChanged } from "./types";

export const bookingEvents = new EventEmitter<{ bookingChanged: [BookingChanged]; error: [Error] }>({
    captureRejections: true
});

function reportNotificationError(error: unknown): void {
    console.error("Booking notification handler failed", error);
}

bookingEvents.on("error", reportNotificationError);

export function publishBookingChanged(change: BookingChanged): void {
    setImmediate(() => {
        try {
            bookingEvents.emit("bookingChanged", change);
        } catch (error) {
            reportNotificationError(error);
        }
    });
}
