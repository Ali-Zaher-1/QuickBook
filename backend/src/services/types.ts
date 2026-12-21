
/**
 * FR2 and FR3 - Services and Availability module.
 * AI assistance: ChatGPT assisted in drafting the
 * module implementation and its tests.
 */

export interface ServiceRecord {
    id: number;
    name: string;
    description: string;
    duration_minutes: number;
    price: string;
}

export interface ServiceDto {
    id: number;
    name: string;
    description: string;
    durationMinutes: number;
    price: number;
}

export interface ServiceAvailabilityRecord {
    id: number;
    is_active: boolean;
}

export interface AvailabilitySlotRecord {
    id: number;
    service_id: number;
    start_time: Date;
    end_time: Date;
}

export interface AvailabilitySlotDto {
    id: number;
    serviceId: number;
    startTime: string;
    endTime: string;
}

export interface ServiceRepositoryContract {
    findActiveServices(): Promise<ServiceRecord[]>;

    findServiceById(
        serviceId: number
    ): Promise<ServiceAvailabilityRecord | null>;

    findAvailableSlots(
        serviceId: number,
        date: string
    ): Promise<AvailabilitySlotRecord[]>;
}
