import type { NextFunction, Request, Response } from "express";
import type { AuthRepository } from "../auth/authRepository";

export class AdminController {
    constructor(private readonly authRepository: AuthRepository) {}

    async getUsers(_req: Request, res: Response, next: NextFunction): Promise<void> {
        try {
            const users = await this.authRepository.findAllUsers();
            res.status(200).json({ users });
        } catch (error) {
            next(error);
        }
    }
}
