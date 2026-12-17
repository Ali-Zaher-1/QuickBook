export type BookingStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

export interface BookingRecord {
    id: number;
    customer_id: number;
    customer_name: string;
    slot_id: number;
    service_name: string;
    staff_id: number;
    staff_name: string;
    start_time: Date;
    end_time: Date;
    status: BookingStatus;
    created_at: Date;
}

export interface BookingDto {
    id: number;
    customerId: number;
    customerName: string;
    slotId: number;
    serviceName: string;
    staffId: number;
    staffName: string;
    startTime: Date;
    endTime: Date;
    status: BookingStatus;
    createdAt: Date;
}
