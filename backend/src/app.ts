import express from "express";
import pool from "./config/database";
import { AuthController } from "./auth/authController";
import { AuthRepository } from "./auth/authRepository";
import { AuthService } from "./auth/authService";
import { requireAuth, requireRole } from "./auth/authMiddleware";
import { ApiError, errorHandler } from "./common/apiError";
import { ServiceRepository } from "./services/serviceRepository";
import { ServiceService } from "./services/serviceService";
import { ServiceController } from "./services/serviceController";
import { BookingRepository } from "./bookings/bookingRepository";
import { BookingService } from "./bookings/bookingService";
import { BookingController } from "./bookings/bookingController";
import { AdminController } from "./admin/adminController";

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
const authenticate = requireAuth(jwtSecret ?? "", authRepository);
const adminController = new AdminController(authRepository);
const bookingRepository = new BookingRepository(pool);
const bookingService = new BookingService(bookingRepository);
const bookingController = new BookingController(bookingService);

app.post("/api/auth/login", (req, res, next) => {
    void authController.login(req, res, next);
});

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

app.get(
    "/api/customer/bookings",
    authenticate,
    requireRole("CUSTOMER"),
    (req, res, next) => {
        void bookingController.getCustomerBookings(req, res, next);
    }
);
app.get(
    "/api/staff/bookings",
    authenticate,
    requireRole("STAFF"),
    (req, res, next) => {
        void bookingController.getStaffBookings(req, res, next);
    }
);
app.get(
    "/api/admin/bookings",
    authenticate,
    requireRole("ADMIN"),
    (req, res, next) => {
        void bookingController.getAllBookings(req, res, next);
    }
);
app.get(
    "/api/admin/users",
    authenticate,
    requireRole("ADMIN"),
    (req, res, next) => {
        void adminController.getUsers(req, res, next);
    }
);
app.get(
    "/api/bookings/:id",
    authenticate,
    requireRole("CUSTOMER", "STAFF", "ADMIN"),
    (req, res, next) => {
        void bookingController.getBooking(req, res, next);
    }
);

app.use((_req, _res, next) => {
    next(new ApiError(404, "NOT_FOUND", "API endpoint not found"));
});
app.use(errorHandler);

export default app;
