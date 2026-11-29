import { useEffect, useState } from "react";
import "./App.css";

function App() {
    const [status, setStatus] = useState("Connecting...");

    useEffect(() => {
        async function checkBackend() {
            try {
                const response = await fetch("/api/health");

                if (!response.ok) {
                    setStatus("Backend unavailable");
                    return;
                }

                const data = await response.json();

                setStatus(
                    data.status === "ok"
                        ? "Backend connected"
                        : "Backend unavailable"
                );
            } catch {
                setStatus("Backend unavailable");
            }
        }

        void checkBackend();
    }, []);

    return (
        <main className="app">
            <h1>QuickBook</h1>

            <p>Service Booking Platform</p>

            <p>Barber and Salon Appointments</p>

            <p className="status">{status}</p>
        </main>
    );
}

export default App;
