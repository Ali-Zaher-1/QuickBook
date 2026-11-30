/**
 * FR2 and FR3 - Frontend data contracts.
 * AI assistance: ChatGPT assisted in drafting
 * the services frontend module.
 */

export interface Service {
    id: number;
    name: string;
    description: string;
    durationMinutes: number;
    price: number;
}

export interface AvailabilitySlot {
    id: number;
    serviceId: number;
    startTime: string;
    endTime: string;
}

export interface ServicesResponse {
    services: Service[];
}

export interface AvailabilityResponse {
    slots: AvailabilitySlot[];
}
