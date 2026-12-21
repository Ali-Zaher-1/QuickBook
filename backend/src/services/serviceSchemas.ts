import { z } from "zod";

export const availabilityRequestSchema = z.object({
    serviceId: z.string()
        .regex(/^\d+$/)
        .transform(Number)
        .pipe(
            z.number()
                .int()
                .min(1)
                .max(2147483647)
        ),

    date: z.iso.date().refine(
        (date) => !date.startsWith("0000"),
        {
            message: "Year must be between 0001 and 9999"
        }
    )
});
