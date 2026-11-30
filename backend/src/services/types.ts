/**
 * FR2 - Services module.
 * AI assistance: ChatGPT assisted in drafting the
 * services module implementation and its tests.
 */export interface ServiceRecord {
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

export interface ServiceRepositoryContract {
    findActiveServices(): Promise<ServiceRecord[]>;
}
