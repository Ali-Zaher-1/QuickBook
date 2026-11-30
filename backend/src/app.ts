import express from "express";
import pool from "./config/database";
import { AuthController } from "./auth/authController";
import { AuthRepository } from "./auth/authRepository";
import { AuthService } from "./auth/authService";
import { requireAuth } from "./auth/authMiddleware";

const app = express();

app.use(express.json());

app.get("/api/health", (_req, res) => {
    res.status(200).json({
        status: "ok"
    });
});

const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
    console.warn("JWT_SECRET is not set; authentication will reject login attempts.");
}

const authRepository = new AuthRepository(pool);
const authService = new AuthService(authRepository, jwtSecret ?? "");
const authController = new AuthController(authService);

app.post("/api/auth/login", (req, res, next) => {
    void authController.login(req, res, next);
});

app.get("/api/auth/me", requireAuth(jwtSecret ?? ""), (req, res) => {
    res.status(200).json({
        user: req.auth
    });
});

export default app;
