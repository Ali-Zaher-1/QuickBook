import type { Booking } from "../bookings/bookingsApi";

export interface StaffSlot {
    id: number;
    serviceId: number;
    serviceName: string;
    startTime: string;
    endTime: string;
    isReserved: boolean;
    hasBookings: boolean;
}
export interface AssignedBooking extends Booking { customerId: number; customerName: string }
export interface SlotInput { serviceId: number; startTime: string; endTime: string }

async function staffRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    const headers = new Headers(options.headers);
    const token = localStorage.getItem("quickbook_token");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(`/api/staff${path}`, { ...options, headers });
    if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error?.message ?? "Unable to complete the staff request");
    }
    return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export async function getStaffSlots(signal: AbortSignal): Promise<StaffSlot[]> {
    return (await staffRequest<{ slots: StaffSlot[] }>("/slots", { signal })).slots;
}
export async function getAssignedBookings(signal: AbortSignal): Promise<AssignedBooking[]> {
    return (await staffRequest<{ bookings: AssignedBooking[] }>("/bookings", { signal })).bookings;
}
export async function addStaffSlot(input: SlotInput): Promise<StaffSlot> {
    return (await staffRequest<{ slot: StaffSlot }>("/slots", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) })).slot;
}
export function removeStaffSlot(id: number): Promise<void> {
    return staffRequest(`/slots/${id}`, { method: "DELETE" });
}
export async function changeBookingStatus(id: number, status: "CONFIRMED" | "COMPLETED"): Promise<AssignedBooking> {
    return (await staffRequest<{ booking: AssignedBooking }>(`/bookings/${id}/status`, { method: "PATCH",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) })).booking;
}
