import { z } from "zod";

const databaseId = z.number().int().min(1).max(2147483647);
export const staffResourceId = z.string().regex(/^\d+$/).transform(Number).pipe(databaseId);

export const slotInputSchema = z.strictObject({
    serviceId: databaseId,
    startTime: z.iso.datetime({ offset: true }),
    endTime: z.iso.datetime({ offset: true })
}).refine((slot) => Date.parse(slot.endTime) > Date.parse(slot.startTime), {
    message: "End time must be after start time", path: ["endTime"]
});

export const staffStatusSchema = z.strictObject({
    status: z.enum(["CONFIRMED", "COMPLETED"])
});
