export type BookingStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

interface BookingState {
    canTransitionTo(target: BookingStatus): boolean;
}

class PendingState implements BookingState {
    canTransitionTo(target: BookingStatus): boolean {
        return target === "CONFIRMED" || target === "CANCELLED";
    }
}

class ConfirmedState implements BookingState {
    canTransitionTo(target: BookingStatus): boolean {
        return target === "COMPLETED" || target === "CANCELLED";
    }
}

class TerminalState implements BookingState {
    canTransitionTo(): boolean {
        return false;
    }
}

// PostgreSQL holds the current state. Stateless handlers can be shared across requests.
const terminal = new TerminalState();
const states: Record<BookingStatus, BookingState> = {
    PENDING: new PendingState(),
    CONFIRMED: new ConfirmedState(),
    COMPLETED: terminal,
    CANCELLED: terminal
};

export function canTransitionBooking(from: BookingStatus, to: BookingStatus): boolean {
    return states[from].canTransitionTo(to);
}

export function allowedSources(to: BookingStatus): BookingStatus[] {
    return (Object.keys(states) as BookingStatus[]).filter(from => canTransitionBooking(from, to));
}

export const cancellableBookingStatuses = Object.freeze(allowedSources("CANCELLED"));
