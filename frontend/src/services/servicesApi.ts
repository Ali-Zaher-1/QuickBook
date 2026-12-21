import type {
    Service,
    AvailabilitySlot,
    ServicesResponse,
    AvailabilityResponse
} from "./types";

async function getJson<T>(
    url: string,
    signal?: AbortSignal
): Promise<T> {
    const response = await fetch(url, { signal });

    if (!response.ok) {
        const payload = await response.json().catch(() => null);

        throw new Error(
            payload?.error?.message ?? "Unable to complete request"
        );
    }

    return response.json() as Promise<T>;
}

export async function getServices(
    signal?: AbortSignal
): Promise<Service[]> {
    const response = await getJson<ServicesResponse>(
        "/api/services",
        signal
    );

    return response.services;
}

export async function getAvailableSlots(
    serviceId: number,
    date: string,
    signal?: AbortSignal
): Promise<AvailabilitySlot[]> {
    const query = new URLSearchParams({ date });

    const response = await getJson<AvailabilityResponse>(
        `/api/services/${serviceId}/slots?${query}`,
        signal
    );

    return response.slots;
}
