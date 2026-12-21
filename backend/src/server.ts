import "dotenv/config";
import app from "./app";
import pool from "./config/database";
import { createBookingNotificationWorker } from "./notifications";

const PORT = Number(process.env.PORT ?? 3000);

async function startServer(): Promise<void> {
    try {
        await pool.query("SELECT 1");

        console.log("Database connected successfully");

        const worker = createBookingNotificationWorker(pool);
        worker.start();
        const server = app.listen(PORT, () => {
            console.log(`QuickBook API running on port ${PORT}`);
        });

        let stopping = false;
        const shutdown = (): void => {
            if (stopping) return;
            stopping = true;
            server.close(() => {
                // Booking events are dispatched on setImmediate after their database commit.
                setImmediate(() => {
                    void worker.stop().then(() => pool.end()).catch((error: unknown) => {
                        console.error("Shutdown failed", error);
                        process.exitCode = 1;
                    });
                });
            });
        };
        process.once("SIGINT", shutdown);
        process.once("SIGTERM", shutdown);
    } catch (error) {
        console.error("Database connection failed:", error);

        await pool.end();
        process.exit(1);
    }
}

void startServer();
