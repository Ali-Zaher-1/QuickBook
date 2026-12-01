import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { getServices } from "../services/servicesApi";
import type { Service } from "../services/types";
import { addStaffSlot, changeBookingStatus, getAssignedBookings, getStaffSlots, removeStaffSlot } from "./staffApi";
import type { AssignedBooking, StaffSlot } from "./staffApi";
import "./StaffDashboard.css";

const appointmentDate = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Europe/Berlin" });
const appointmentTime = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "Europe/Berlin" });
const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
function appointment(start: string, end: string): string {
    return `${appointmentDate.format(new Date(start))}, ${appointmentTime.formatRange(new Date(start), new Date(end))}`;
}

export default function StaffDashboard() {
    const [services, setServices] = useState<Service[]>([]);
    const [slots, setSlots] = useState<StaffSlot[]>([]);
    const [bookings, setBookings] = useState<AssignedBooking[]>([]);
    const [serviceId, setServiceId] = useState("");
    const [startTime, setStartTime] = useState("");
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [actionError, setActionError] = useState("");
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [revision, setRevision] = useState(0);
    const [loadedAt, setLoadedAt] = useState(() => Date.now());

    function refresh() {
        setLoading(true);
        setLoadError("");
        setRevision((value) => value + 1);
    }

    useEffect(() => {
        const controller = new AbortController();
        async function load() {
            try {
                const [nextServices, nextSlots, nextBookings] = await Promise.all([
                    getServices(controller.signal), getStaffSlots(controller.signal), getAssignedBookings(controller.signal)
                ]);
                if (!controller.signal.aborted) {
                    setServices(nextServices);
                    setSlots(nextSlots);
                    setBookings(nextBookings);
                    setLoadedAt(Date.now());
                }
            } catch (error) {
                if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Unable to load your schedule");
            } finally {
                if (!controller.signal.aborted) setLoading(false);
            }
        }
        void load();
        return () => controller.abort();
    }, [revision]);

    const selectedService = services.find((service) => service.id === Number(serviceId));

    async function perform(action: () => Promise<unknown>, success: string) {
        setBusy(true);
        setActionError("");
        setMessage("");
        try {
            await action();
            setMessage(success);
            refresh();
        } catch (error) {
            setActionError(error instanceof Error ? error.message : "Unable to update your schedule");
            // A conflict may mean another user has changed a booking; reload current data.
            refresh();
        } finally { setBusy(false); }
    }

    function handleAdd(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const start = new Date(startTime);
        if (!selectedService || !Number.isFinite(start.getTime()) || start.getTime() <= Date.now()) {
            setActionError("Select a service and a future start time.");
            return;
        }
        const end = new Date(start.getTime() + selectedService.durationMinutes * 60000);
        void perform(async () => {
            await addStaffSlot({ serviceId: selectedService.id, startTime: start.toISOString(), endTime: end.toISOString() });
            setStartTime("");
        }, "Availability added.");
    }

    return (
        <section className="staff-dashboard" aria-label="Staff schedule">
            <div className="staff-heading">
                <div><h3>My Schedule</h3><p>Manage your availability and assigned appointments.</p></div>
                <button type="button" className="secondary-button" disabled={busy || loading}
                    onClick={refresh}>Refresh schedule</button>
            </div>
            {message && <p className="staff-success" role="status">{message}</p>}
            {actionError && <p className="staff-error" role="alert">{actionError}</p>}
            {loading && <p role="status">Loading your schedule...</p>}
            {loadError && <p className="staff-error" role="alert">{loadError} Use Refresh schedule to try again.</p>}

            {!loading && !loadError && <>
                <div className="staff-summary" aria-label="Schedule overview">
                    <p><strong>{slots.filter((slot) => new Date(slot.startTime).getTime() > loadedAt).length}</strong> upcoming slots</p>
                    <p><strong>{bookings.filter((booking) => booking.status === "PENDING").length}</strong> awaiting confirmation</p>
                    <p><strong>{bookings.filter((booking) => booking.status === "CONFIRMED").length}</strong> confirmed bookings</p>
                </div>

                <section aria-labelledby="staff-add-heading">
                    <h4 id="staff-add-heading">Add availability</h4>
                    {services.length === 0 ? <p>No active services are available.</p> : (
                        <form className="staff-slot-form" onSubmit={handleAdd}>
                            <label htmlFor="staff-service">Service
                                <select id="staff-service" required value={serviceId} disabled={busy}
                                    onChange={(event) => setServiceId(event.target.value)}>
                                    <option value="">Select a service</option>
                                    {services.map((service) => <option key={service.id} value={service.id}>
                                        {service.name} ({service.durationMinutes} minutes)
                                    </option>)}
                                </select>
                            </label>
                            <label htmlFor="staff-start">Start time ({deviceTimeZone})
                                <input id="staff-start" type="datetime-local" required value={startTime} disabled={busy}
                                    onChange={(event) => setStartTime(event.target.value)} />
                            </label>
                            <p>The end time is calculated from the service duration. Slots cannot overlap.</p>
                            <button className="staff-primary" type="submit" disabled={busy || !selectedService || !startTime}>
                                {busy ? "Saving..." : "Add availability"}
                            </button>
                        </form>
                    )}
                </section>

                <section aria-labelledby="staff-slots-heading">
                    <h4 id="staff-slots-heading">Your availability</h4>
                    <p>Appointment times below are in Europe/Berlin. Slots with booking history are kept for reference.</p>
                    {slots.length === 0 ? <p>You have no availability yet.</p> : <ul className="staff-list">
                        {slots.map((slot) => <li key={slot.id} className="staff-card">
                            <div><strong>{slot.serviceName}</strong>
                                <p><time dateTime={slot.startTime}>{appointment(slot.startTime, slot.endTime)}</time></p>
                                <span>{slot.isReserved ? "Reserved" : slot.hasBookings ? "Cancelled booking history" : "Unbooked"}</span>
                            </div>
                            <button type="button" className="secondary-button" disabled={busy || slot.hasBookings}
                                aria-label={`Remove availability #${slot.id}`}
                                onClick={() => void perform(() => removeStaffSlot(slot.id), "Availability removed.")}>Remove</button>
                        </li>)}
                    </ul>}
                </section>

                <section aria-labelledby="staff-bookings-heading">
                    <h4 id="staff-bookings-heading">Assigned bookings</h4>
                    {bookings.length === 0 ? <p>No bookings are assigned to you.</p> : <ul className="staff-list">
                        {bookings.map((booking) => <li key={booking.id} className="staff-card">
                            <div><strong>{booking.serviceName} - {booking.customerName}</strong>
                                <p><time dateTime={booking.startTime}>{appointment(booking.startTime, booking.endTime)}</time></p>
                                <span>Booking #{booking.id} · {booking.status}</span>
                            </div>
                            {(booking.status === "PENDING" || booking.status === "CONFIRMED") && (
                                <button type="button" className="staff-primary" disabled={busy}
                                    aria-label={`${booking.status === "PENDING" ? "Confirm" : "Complete"} booking #${booking.id}`}
                                    onClick={() => void perform(() => changeBookingStatus(booking.id,
                                        booking.status === "PENDING" ? "CONFIRMED" : "COMPLETED"), `Booking #${booking.id} updated.`)}>
                                    {booking.status === "PENDING" ? "Confirm booking" : "Complete booking"}
                                </button>
                            )}
                        </li>)}
                    </ul>}
                </section>
            </>}
        </section>
    );
}
