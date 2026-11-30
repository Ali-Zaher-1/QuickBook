import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import "./App.css";

function App() {
    const [status, setStatus] = useState("Connecting...");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loginError, setLoginError] = useState("");
    const [loggedInUser, setLoggedInUser] = useState<{ name: string; role: string } | null>(null);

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

    async function handleLogin(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setLoginError("");

        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password })
            });
            const data = await response.json();

            if (!response.ok) {
                setLoginError(data.error ?? "Login failed");
                return;
            }

            localStorage.setItem("quickbook_token", data.token);
            setLoggedInUser(data.user);
            setPassword("");
        } catch {
            setLoginError("Unable to connect to the server");
        }
    }

    return (
        <main className="app">
            <h1>QuickBook</h1>

            <p>Service Booking Platform</p>

            <p>Barber and Salon Appointments</p>

            <p className="status">{status}</p>

            {loggedInUser ? (
                <section className="login-card">
                    <h2>Welcome, {loggedInUser.name}</h2>
                    <p>Signed in as {loggedInUser.role}</p>
                    <button
                        type="button"
                        onClick={() => {
                            localStorage.removeItem("quickbook_token");
                            setLoggedInUser(null);
                        }}
                    >
                        Sign out
                    </button>
                </section>
            ) : (
                <form className="login-card" onSubmit={handleLogin}>
                    <h2>Sign in</h2>
                    <label htmlFor="email">Email</label>
                    <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                    />
                    <label htmlFor="password">Password</label>
                    <input
                        id="password"
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        required
                    />
                    {loginError && <p className="login-error">{loginError}</p>}
                    <button type="submit">Login</button>
                </form>
            )}
        </main>
    );
}

export default App;
