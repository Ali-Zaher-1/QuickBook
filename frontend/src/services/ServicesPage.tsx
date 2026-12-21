import { useEffect, useRef, useState } from "react";
import { BookingRequestError, createBooking } from "../bookings/bookingsApi";
import { getServices, getAvailableSlots } from "./servicesApi";
import type { Service, AvailabilitySlot } from "./types";
import "./ServicesPage.css";

const timeZone = "Europe/Berlin";

function formatTime(value: string): string {
    return new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone
    }).format(new Date(value));
}

export default function ServicesPage({ onBookingCreated }: { onBookingCreated: (id: number) => void }) {
    const [services, setServices] = useState<Service[]>([]);
    const [selectedService, setSelectedService] =
        useState<Service | null>(null);

    const [date, setDate] = useState("");
    const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
    const [selectedSlot, setSelectedSlot] =
        useState<AvailabilitySlot | null>(null);

    const [loadingServices, setLoadingServices] = useState(true);
    const [loadingSlots, setLoadingSlots] = useState(false);

    const [servicesError, setServicesError] = useState("");
    const [slotsError, setSlotsError] = useState("");
    const [bookingError, setBookingError] = useState("");
    const [submittingBooking, setSubmittingBooking] = useState(false);
    const [availabilityVersion, setAvailabilityVersion] = useState(0);
    const bookingRequest = useRef<AbortController | null>(null);

    const serviceId = selectedService?.id;

    useEffect(() => {
        const controller = new AbortController();

        async function loadServices() {
            try {
                const result = await getServices(controller.signal);

                if (!controller.signal.aborted) {
                    setServices(result);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    setServicesError(
                        error instanceof Error
                            ? error.message
                            : "Unable to load services"
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingServices(false);
                }
            }
        }

        void loadServices();

        return () => controller.abort();
    }, []);

    useEffect(() => {
        if (serviceId === undefined || !date) {
            return;
        }

        const controller = new AbortController();

        async function loadSlots(id: number, selectedDate: string) {
            try {
                const result = await getAvailableSlots(
                    id,
                    selectedDate,
                    controller.signal
                );

                if (!controller.signal.aborted) {
                    setSlots(result);
                }
            } catch (error) {
                if (!controller.signal.aborted) {
                    setSlotsError(
                        error instanceof Error
                            ? error.message
                            : "Unable to load availability"
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoadingSlots(false);
                }
            }
        }

        void loadSlots(serviceId, date);

        return () => controller.abort();
    }, [serviceId, date, availabilityVersion]);

    useEffect(() => () => bookingRequest.current?.abort(), []);

    async function handleBook() {
        if (serviceId === undefined || !selectedSlot || bookingRequest.current) {
            return;
        }
        const controller = new AbortController();
        bookingRequest.current = controller;
        setBookingError("");
        setSubmittingBooking(true);
        try {
            const booking = await createBooking(serviceId, selectedSlot.id, controller.signal);
            if (!controller.signal.aborted) {
                onBookingCreated(booking.id);
            }
        } catch (error) {
            if (controller.signal.aborted) {
                return;
            }
            setBookingError(error instanceof Error ? error.message : "Unable to book this appointment");
            if (error instanceof BookingRequestError && error.code === "SLOT_UNAVAILABLE") {
                setSelectedSlot(null);
                setSlots([]);
                setSlotsError("");
                setLoadingSlots(true);
                setAvailabilityVersion((version) => version + 1);
            }
        } finally {
            bookingRequest.current = null;
            if (!controller.signal.aborted) {
                setSubmittingBooking(false);
            }
        }
    }

    function handleServiceSelection(service: Service) {
        if (service.id === serviceId) {
            return;
        }

        setSelectedService(service);
        setBookingError("");
        setSelectedSlot(null);
        setSlots([]);
        setSlotsError("");
        setLoadingSlots(Boolean(date));
    }

    function handleDateChange(value: string) {
        setDate(value);
        setBookingError("");
        setSelectedSlot(null);
        setSlots([]);
        setSlotsError("");
        setLoadingSlots(
            Boolean(selectedService && value)
        );
    }

    return (
        <section className="services-page">
            <h3>Available services</h3>

            {loadingServices && (
                <p role="status">Loading services...</p>
            )}

            {servicesError && (
                <p className="services-error" role="alert">
                    {servicesError}
                </p>
            )}

            {!loadingServices &&
                !servicesError &&
                services.length === 0 && (
                    <p>No services are currently available.</p>
                )}

            <div className="services-grid">
                {services.map((service) => (
                    <button
                        key={service.id}
                        type="button"
                        disabled={submittingBooking}
                        className={
                            serviceId === service.id
                                ? "service-card selected"
                                : "service-card"
                        }
                        aria-pressed={serviceId === service.id}
                        onClick={() =>
                            handleServiceSelection(service)
                        }
                    >
                        <strong>{service.name}</strong>
                        <span>{service.description}</span>
                        <span>
                            {service.durationMinutes} minutes
                        </span>
                        <strong>€{service.price.toFixed(2)}</strong>
                    </button>
                ))}
            </div>

            {selectedService && (
                <div className="availability-section">
                    <h3>Check availability</h3>

                    <label htmlFor="appointment-date">
                        Appointment date
                    </label>

                    <input
                        id="appointment-date"
                        type="date"
                        disabled={submittingBooking}
                        value={date}
                        onChange={(event) =>
                            handleDateChange(event.target.value)
                        }
                    />

                    {date && (
                        <>
                            <h4>Available time slots</h4>
                            <p>All times are in Europe/Berlin.</p>

                            {loadingSlots && (
                                <p role="status">
                                    Loading available slots...
                                </p>
                            )}

                            {slotsError && (
                                <p
                                    className="services-error"
                                    role="alert"
                                >
                                    {slotsError}
                                </p>
                            )}

                            {!loadingSlots &&
                                !slotsError &&
                                slots.length === 0 && (
                                    <p>
                                        No available slots for this date.
                                    </p>
                                )}

                            <div className="slots-grid">
                                {slots.map((slot) => (
                                    <button
                                        key={slot.id}
                                        type="button"
                                        disabled={submittingBooking}
                                        className={
                                            selectedSlot?.id === slot.id
                                                ? "slot-button selected"
                                                : "slot-button"
                                        }
                                        aria-pressed={
                                            selectedSlot?.id === slot.id
                                        }
                                        onClick={() => {
                                            setBookingError("");
                                            setSelectedSlot(slot);
                                        }}
                                    >
                                        {formatTime(slot.startTime)}
                                        {" – "}
                                        {formatTime(slot.endTime)}
                                    </button>
                                ))}
                            </div>
                        </>
                    )}
                </div>
            )}

            {bookingError && <p className="services-error" role="alert">{bookingError}</p>}

            {selectedService && selectedSlot && (
                <div className="appointment-summary">
                    <h4>Selected appointment</h4>
                    <p>{selectedService.name}</p>
                    <p>{date}</p>
                    <p>
                        {formatTime(selectedSlot.startTime)}
                        {" – "}
                        {formatTime(selectedSlot.endTime)}
                    </p>
                    <strong>
                        €{selectedService.price.toFixed(2)}
                    </strong>
                    <button
                        className="secondary-button book-appointment"
                        type="button"
                        disabled={submittingBooking}
                        onClick={() => void handleBook()}
                    >
                        {submittingBooking ? "Booking…" : "Book appointment"}
                    </button>
                </div>
            )}
        </section>
    );
}
