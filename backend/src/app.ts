import path from "node:path";
import express from "express";
import pool from "./config/database";
import { AuthController } from "./auth/authController";
import { AuthRepository } from "./auth/authRepository";
import { AuthService } from "./auth/authService";
import { AdminController } from "./admin/adminController";
import { requireAuth, requireRole } from "./auth/authMiddleware";
import { ApiError, errorHandler } from "./common/apiError";
import { ServiceRepository } from "./services/serviceRepository";
import { ServiceService } from "./services/serviceService";
import { ServiceController } from "./services/serviceController";
import { createBookingRouter } from "./bookings/bookingController";
import { publishBookingChanged } from "./bookings/bookingEvents";
import { BookingRepository } from "./bookings/bookingRepository";
import { BookingService } from "./bookings/bookingService";
import { createStaffRouter } from "./staff/staffController";
import { StaffRepository } from "./staff/staffRepository";
import { StaffService } from "./staff/staffService";

const app = express();

app.use(express.json());

// Opt-in single-origin deployment of the compiled Vite application.
if (process.env.QUICKBOOK_SERVE_UI === "true") {
    app.use(express.static(path.resolve(__dirname, "../../frontend/dist"), { index: "index.html" }));
}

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

const authenticate = requireAuth(jwtSecret ?? "", authRepository);
app.get("/api/auth/me", authenticate, (req, res, next) => {
    const auth = req.auth;
    if (!auth) {
        next(new Error("Authentication middleware did not attach user claims"));
        return;
    }

    res.status(200).json({
        user: {
            id: auth.sub,
            name: auth.name,
            email: auth.email,
            role: auth.role
        }
    });
});

// FR2 - Services
const serviceRepository = new ServiceRepository(pool);
const serviceService = new ServiceService(serviceRepository);
const serviceController = new ServiceController(serviceService);

app.get("/api/services", (req, res, next) => {
    void serviceController.getServices(req, res, next);
});

// FR3 - Availability
app.get("/api/services/:id/slots", (req, res, next) => {
    void serviceController.getAvailableSlots(req, res, next);
});

const bookingService = new BookingService(new BookingRepository(pool), publishBookingChanged);
app.use("/api/bookings", createBookingRouter(bookingService, authenticate));

const admin = new AdminController(authRepository);
app.get("/api/admin/users", authenticate, requireRole("ADMIN"), admin.getUsers.bind(admin));
app.get("/api/admin/bookings", authenticate, requireRole("ADMIN"), async (_req, res) => {
    res.json({ bookings: await bookingService.getAllBookings() });
});

const staffService = new StaffService(new StaffRepository(pool), publishBookingChanged);
app.use("/api/staff", createStaffRouter(staffService, authenticate));

app.use((_req, _res, next) => {
    next(new ApiError(404, "NOT_FOUND", "API endpoint not found"));
});
app.use(errorHandler);

export default app;
