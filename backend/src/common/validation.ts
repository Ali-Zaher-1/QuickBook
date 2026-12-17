import { z } from "zod";
import { ApiError } from "./apiError";

export function validateBody<TSchema extends z.ZodType>(
    schema: TSchema,
    body: unknown
): z.infer<TSchema> {
    const result = schema.safeParse(body);
    if (!result.success) {
        throw new ApiError(
            400,
            "INVALID_REQUEST",
            "Invalid request input",
            result.error.flatten()
        );
    }
    return result.data;
}

export function validateParams<TSchema extends z.ZodType>(
    schema: TSchema,
    params: unknown
): z.infer<TSchema> {
    const result = schema.safeParse(params);
    if (!result.success) {
        throw new ApiError(
            400,
            "INVALID_REQUEST",
            "Invalid request input",
            result.error.flatten()
        );
    }
    return result.data;
}
