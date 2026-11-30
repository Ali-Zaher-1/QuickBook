import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class ApiError extends Error {
    constructor(
        public readonly statusCode: number,
        public readonly code: string,
        message: string,
        public readonly details?: unknown
    ) {
        super(message);
        this.name = "ApiError";
    }
}

export function errorHandler(
    error: unknown,
    _req: Request,
    res: Response,
    _next: NextFunction
): void {
    if (error instanceof ApiError) {
        res.status(error.statusCode).json({
            error: {
                code: error.code,
                message: error.message,
                ...(error.details === undefined ? {} : { details: error.details })
            }
        });
        return;
    }

    if (error instanceof ZodError) {
        res.status(400).json({
            error: {
                code: "INVALID_REQUEST",
                message: "Invalid request input",
                details: error.flatten()
            }
        });
        return;
    }

    if (
        error instanceof SyntaxError
        && "status" in error
        && error.status === 400
    ) {
        res.status(400).json({
            error: {
                code: "INVALID_JSON",
                message: "Request body must contain valid JSON"
            }
        });
        return;
    }

    console.error("Unhandled API error", error);
    res.status(500).json({
        error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "An unexpected error occurred"
        }
    });
}
