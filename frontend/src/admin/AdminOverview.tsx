import { useEffect, useState } from "react";

interface User {
    id: number;
    name: string;
    email: string;
    role: string;
}

interface Appointment {
    id: number;
    serviceName: string;
    customerName: string;
    staffName: string;
    startTime: string;
    status: string;
}

const berlin = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin"
});

export default function AdminOverview({ resource }: { resource: "users" | "bookings" }) {
    const [rows, setRows] = useState<(User | Appointment)[] | null>(null);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            const response = await fetch(`/api/admin/${resource}`, {
                headers: { Authorization: `Bearer ${localStorage.getItem("quickbook_token")}` },
                signal: controller.signal
            });
            if (!response.ok) {
                throw new Error(response.status === 401 || response.status === 403
                    ? "Admin access unavailable. Sign in again."
                    : `Unable to load ${resource}.`);
            }
            const data = await response.json();
            if (!controller.signal.aborted) setRows(data[resource]);
        }
        load().catch((reason: unknown) => {
            if (!controller.signal.aborted) {
                setError(reason instanceof Error ? reason.message : "Unable to load records.");
            }
        });
        return () => controller.abort();
    }, [resource]);

    return (
        <section>
            <h3>{resource === "users" ? "Users" : "All bookings"}</h3>
            {error ? <p role="alert">{error}</p> :
                !rows ? <p role="status">Loading…</p> :
                !rows.length ? <p>No {resource} found.</p> :
                <ul>
                    {rows.map(row => (
                        <li key={row.id}>
                            {"email" in row
                                ? <><strong>{row.name}</strong> · {row.email} · {row.role}</>
                                : <><strong>#{row.id} {row.serviceName}</strong> · {row.customerName} with {row.staffName} · {berlin.format(new Date(row.startTime))} (Berlin) · {row.status}</>}
                        </li>
                    ))}
                </ul>}
        </section>
    );
}
