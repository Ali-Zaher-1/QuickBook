import { useEffect, useState } from "react";
import { cancelBooking, getMyBookings } from "./bookingsApi";
import type { Booking } from "./bookingsApi";
import "./MyBookingsPage.css";

const appointmentDate = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeZone: "Europe/Berlin"
});
const appointmentTime = new Intl.DateTimeFormat("en-GB", {
    timeStyle: "short",
    timeZone: "Europe/Berlin"
});
const statusLabels: Record<Booking["status"], string> = {
    PENDING: "Pending confirmation",
    CONFIRMED: "Confirmed",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled"
};

interface MyBookingsPageProps {
    confirmedBookingId: number | null;
}

export default function MyBookingsPage({ confirmedBookingId }: MyBookingsPageProps) {
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [listError, setListError] = useState("");
    const [cancellingId, setCancellingId] = useState<number | null>(null);
    const [cancellationMessage, setCancellationMessage] = useState("");
    const [cancellationError, setCancellationError] = useState("");

    useEffect(() => {
        const controller = new AbortController();
        async function loadBookings() {
            try {
                const result = await getMyBookings(controller.signal);
                if (!controller.signal.aborted) {
                    setBookings(result);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    setListError(error instanceof Error ? error.message : "Unable to load your bookings");
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoading(false);
                }
            }
        }

        void loadBookings();
        return () => controller.abort();
    }, []);

    async function handleCancel(id: number) {
        setCancellingId(id);
        setCancellationError("");
        setCancellationMessage("");
        try {
            const cancelled = await cancelBooking(id);
            setBookings((current) => current.map((booking) => booking.id === id ? cancelled : booking));
            setCancellationMessage(`Booking #${id} cancelled.`);
        } catch (error) {
            setCancellationError(error instanceof Error ? error.message : "Unable to cancel this booking");
        } finally {
            setCancellingId(null);
        }
    }

    // Creation succeeds independently of the subsequent history request.
    const showConfirmation = confirmedBookingId !== null && !bookings.some(
        booking => booking.id === confirmedBookingId && booking.status === "CANCELLED"
    );

    return (
        <section>
            <h3>My Bookings</h3>
            {showConfirmation && (
                <p className="booking-message" role="status">
                    Appointment booked. Your reference is #{confirmedBookingId}.
                </p>
            )}
            {isLoading && <p role="status">Loading your bookings…</p>}
            {listError && <p className="booking-error" role="alert">{listError}</p>}
            {!isLoading && !listError && bookings.length === 0 && <p>You have no bookings yet.</p>}
            {cancellationMessage && <p className="booking-message" role="status">{cancellationMessage}</p>}
            {cancellationError && <p className="booking-error" role="alert">{cancellationError}</p>}

            {bookings.length > 0 && (
                <>
                    <p>All times are in Europe/Berlin.</p>
                    <ul className="booking-list">
                        {bookings.map((booking) => (
                            <li className="booking-card" key={booking.id}>
                                <div>
                                    <h4>{booking.serviceName}</h4>
                                    <p>
                                        <time dateTime={booking.startTime}>
                                            {appointmentDate.format(new Date(booking.startTime))} · {appointmentTime.formatRange(
                                                new Date(booking.startTime), new Date(booking.endTime)
                                            )}
                                        </time>
                                    </p>
                                    <p>Booking #{booking.id}</p>
                                </div>
                                <div className="booking-actions">
                                    <span className={`booking-status ${booking.status.toLowerCase()}`}>
                                        {statusLabels[booking.status]}
                                    </span>
                                    {(booking.status === "PENDING" || booking.status === "CONFIRMED") && (
                                        <button
                                            className="secondary-button"
                                            type="button"
                                            disabled={cancellingId !== null}
                                            aria-label={`Cancel booking #${booking.id}`}
                                            onClick={() => void handleCancel(booking.id)}
                                        >
                                            {cancellingId === booking.id ? "Cancelling…" : "Cancel booking"}
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </section>
    );
}
