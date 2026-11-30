import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import {
    AuthenticationError,
    AuthService
} from "./authService";

const loginSchema = z.object({
    email: z.string().trim().email("Email must be a valid email address"),
    password: z.string().min(1, "Password is required")
});

export class AuthController {
    constructor(private readonly service: AuthService) {}

    async login(req: Request, res: Response, next: NextFunction): Promise<void> {
        const parsed = loginSchema.safeParse(req.body);
        if (!parsed.success) {
            res.status(400).json({
                error: "Invalid login input",
                details: parsed.error.flatten()
            });
            return;
        }

        try {
            const result = await this.service.login(
                parsed.data.email,
                parsed.data.password
            );
            res.status(200).json(result);
        } catch (error) {
            if (error instanceof AuthenticationError) {
                res.status(error.statusCode).json({
                    error: error.message
                });
                return;
            }
            next(error);
        }
    }
}
