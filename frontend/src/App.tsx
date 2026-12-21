import AdminOverview from "./admin/AdminOverview";
import ServicesPage from "./services/ServicesPage";
import MyBookingsPage from "./bookings/MyBookingsPage";
import StaffDashboard from "./staff/StaffDashboard";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import "./App.css";

type UserRole = "CUSTOMER" | "STAFF" | "ADMIN";

interface AuthUser {
    id: number;
    name: string;
    email: string;
    role: UserRole;
}

interface AuthPage {
    id: string;
    label: string;
    description: string;
}

const pagesByRole: Record<UserRole, AuthPage[]> = {
    CUSTOMER: [
    {
        id: "home",
        label: "Customer Home",
        description: "Customer account overview."
    },
    {
        id: "services",
        label: "Services",
        description: "Browse services and available appointments."
    },
    {
        id: "bookings",
        label: "My Bookings",
        description: "Your booking area is protected by your customer role."
    }
],
    STAFF: [
        { id: "home", label: "Staff Home", description: "Staff account overview." },
        { id: "schedule", label: "My Schedule", description: "Your schedule area is protected by your staff role." }
    ],
    ADMIN: [
        { id: "home", label: "Admin Home", description: "Administration overview." },
        { id: "users", label: "Users", description: "View registered accounts." },
        { id: "bookings", label: "All bookings", description: "Review appointments." }
    ]
};

function isAuthUser(value: unknown): value is AuthUser {
    if (!value || typeof value !== "object") {
        return false;
    }

    const user = value as Record<string, unknown>;
    const role = user.role;
    return typeof user.id === "number"
        && typeof user.name === "string"
        && typeof user.email === "string"
        && typeof role === "string"
        && ["CUSTOMER", "STAFF", "ADMIN"].includes(role);
}

function getApiError(payload: unknown): string {
    if (!payload || typeof payload !== "object") {
        return "Request failed";
    }
    const error = (payload as { error?: unknown }).error;
    if (error && typeof error === "object" && "message" in error) {
        const message = (error as { message?: unknown }).message;
        if (typeof message === "string") {
            return message;
        }
    }
    return "Request failed";
}

function App() {
    const [status, setStatus] = useState("Connecting...");
    const [authState, setAuthState] = useState<"checking" | "signed-out" | "signed-in">("checking");
    const [loggedInUser, setLoggedInUser] = useState<AuthUser | null>(null);
    const [activePage, setActivePage] = useState("home");
    const [confirmedBookingId, setConfirmedBookingId] = useState<number | null>(null);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loginError, setLoginError] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        let cancelled = false;

        async function checkBackend() {
            try {
                const response = await fetch("/api/health");
                if (!response.ok) {
                    setStatus("Backend unavailable");
                    return;
                }
                const data = await response.json();
                setStatus(data.status === "ok" ? "Backend connected" : "Backend unavailable");
            } catch {
                setStatus("Backend unavailable");
            }
        }

        async function restoreAuthentication() {
            const token = localStorage.getItem("quickbook_token");
            if (!token) {
                if (!cancelled) setAuthState("signed-out");
                return;
            }

            try {
                const response = await fetch("/api/auth/me", {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (response.status === 401) {
                    localStorage.removeItem("quickbook_token");
                    if (!cancelled) setAuthState("signed-out");
                    return;
                }
                if (!response.ok) {
                    throw new Error("Stored token is no longer valid");
                }
                const data: { user?: unknown } = await response.json();
                if (!isAuthUser(data.user)) {
                    localStorage.removeItem("quickbook_token");
                    throw new Error("Invalid user data");
                }
                if (!cancelled) {
                    setLoggedInUser(data.user);
                    setAuthState("signed-in");
                }
            } catch {
                if (!cancelled) {
                    setLoginError("Unable to verify your saved session. Please try signing in.");
                    setAuthState("signed-out");
                }
            }
        }

        void checkBackend();
        void restoreAuthentication();
        return () => {
            cancelled = true;
        };
    }, []);

    async function handleLogin(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setLoginError("");
        setIsSubmitting(true);

        try {
            const response = await fetch("/api/auth/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password })
            });
            const data: { token?: unknown; user?: unknown; error?: unknown } = await response.json();

            if (!response.ok) {
                setLoginError(getApiError(data));
                return;
            }
            if (typeof data.token !== "string" || !isAuthUser(data.user)) {
                setLoginError("The server returned an invalid login response");
                return;
            }

            localStorage.setItem("quickbook_token", data.token);
            setLoggedInUser(data.user);
            setActivePage("home");
            setAuthState("signed-in");
            setPassword("");
        } catch {
            setLoginError("Unable to connect to the server");
        } finally {
            setIsSubmitting(false);
        }
    }

    function handleLogout() {
        localStorage.removeItem("quickbook_token");
        setLoggedInUser(null);
        setActivePage("home");
        setConfirmedBookingId(null);
        setLoginError("");
        setAuthState("signed-out");
    }

    function handleBookingCreated(id: number) {
        setConfirmedBookingId(id);
        setActivePage("bookings");
    }

    const rolePages = loggedInUser ? pagesByRole[loggedInUser.role] : [];
    const currentPage = rolePages.find((page) => page.id === activePage) ?? rolePages[0];

    return (
        <main className="app">
            <header className="app-header">
                <div>
                    <h1>QuickBook</h1>
                    <p>Service Booking Platform</p>
                </div>
                <p className="status" role="status">{status}</p>
            </header>

            {authState === "checking" ? (
                <p className="auth-message" role="status">Checking your session...</p>
            ) : authState === "signed-in" && loggedInUser && currentPage ? (
                <section className="dashboard" aria-label="Protected account area">
                    <div className="dashboard-heading">
                        <div>
                            <h2>Welcome, {loggedInUser.name}</h2>
                            <p>{loggedInUser.email} | {loggedInUser.role}</p>
                        </div>
                        <button type="button" className="secondary-button" onClick={handleLogout}>
                            Sign out
                        </button>
                    </div>
                    <nav className="role-navigation" aria-label={`${loggedInUser.role} navigation`}>
                        {rolePages.map((page) => (
                            <button
                                type="button"
                                key={page.id}
                                aria-current={currentPage.id === page.id ? "page" : undefined}
                                className={currentPage.id === page.id ? "active" : ""}
                                onClick={() => {
                                    if (page.id !== currentPage.id) {
                                        setConfirmedBookingId(null);
                                        setActivePage(page.id);
                                    }
                                }}
                            >
                                {page.label}
                            </button>
                        ))}
                    </nav>
                    <article className="protected-page">
                        {loggedInUser.role === "CUSTOMER" && currentPage.id === "services" ? (
                            <ServicesPage onBookingCreated={handleBookingCreated} />
                        ) : loggedInUser.role === "CUSTOMER" && currentPage.id === "bookings" ? (
                            <MyBookingsPage confirmedBookingId={confirmedBookingId} />
                        ) : loggedInUser.role === "STAFF" && currentPage.id === "schedule" ? (
                            <StaffDashboard />
                        ) : loggedInUser.role === "ADMIN" && (currentPage.id === "users" || currentPage.id === "bookings") ? (
                            <AdminOverview key={currentPage.id} resource={currentPage.id} />
                        ) : (
                            <>
                                <h3>{currentPage.label}</h3>
                                <p>{currentPage.description}</p>
                            </>
                        )}
                    </article>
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
                        autoComplete="username"
                        required
                    />
                    <label htmlFor="password">Password</label>
                    <input
                        id="password"
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete="current-password"
                        required
                    />
                    {loginError && <p className="login-error" role="alert">{loginError}</p>}
                    <button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? "Signing in..." : "Login"}
                    </button>
                </form>
            )}
        </main>
    );
}

export default App;
