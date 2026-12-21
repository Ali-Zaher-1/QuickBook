export type BookingStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

const transitions: Record<BookingStatus, readonly BookingStatus[]> = {
    PENDING: ["CONFIRMED", "CANCELLED"],
    CONFIRMED: ["COMPLETED", "CANCELLED"],
    COMPLETED: [],
    CANCELLED: []
};

export function canTransitionBooking(from: BookingStatus, to: BookingStatus): boolean {
    return transitions[from].includes(to);
}

export const cancellableBookingStatuses = (Object.keys(transitions) as BookingStatus[])
    .filter((status) => canTransitionBooking(status, "CANCELLED"));

export function allowedSources(to: BookingStatus): BookingStatus[] {
    return (Object.keys(transitions) as BookingStatus[]).filter(from => canTransitionBooking(from, to));
}
