import type { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { validateBody } from "../common/validation";
import { AuthService } from "./authService";

const loginSchema = z.object({
    email: z.string().trim().email("Email must be a valid email address"),
    password: z.string().min(1, "Password is required")
});

export class AuthController {
    constructor(private readonly service: AuthService) {}

    async login(req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const input = validateBody(loginSchema, req.body);
            const result = await this.service.login(input.email, input.password);
            res.status(200).json(result);
        } catch (error) {
            next(error);
        }
    }
}
