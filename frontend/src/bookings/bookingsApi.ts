export interface Booking {
    id: number;
    serviceId: number;
    slotId: number;
    serviceName: string;
    startTime: string;
    endTime: string;
    status: "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";
    createdAt: string;
}

export class BookingRequestError extends Error {
    readonly code: string;

    constructor(code: string, message: string) {
        super(message);
        this.code = code;
    }
}

async function requestBookings<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers);
    const token = localStorage.getItem("quickbook_token");
    if (token) {
        headers.set("Authorization", `Bearer ${token}`);
    }

    const response = await fetch(`/api/bookings${path}`, { ...options, headers });
    if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new BookingRequestError(
            payload?.error?.code ?? "REQUEST_FAILED",
            payload?.error?.message ?? "Unable to complete the booking request"
        );
    }
    return response.json() as Promise<T>;
}

export async function createBooking(serviceId: number, slotId: number, signal: AbortSignal): Promise<Booking> {
    const { booking } = await requestBookings<{ booking: Booking }>("", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serviceId, slotId }),
        signal
    });
    return booking;
}

export async function getMyBookings(signal: AbortSignal): Promise<Booking[]> {
    const { bookings } = await requestBookings<{ bookings: Booking[] }>("/me", { signal });
    return bookings;
}

export async function cancelBooking(id: number): Promise<Booking> {
    const { booking } = await requestBookings<{ booking: Booking }>(`/${id}/cancel`, {
        method: "PATCH"
    });
    return booking;
}
