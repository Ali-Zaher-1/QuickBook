/** Interpret an unavailable or throwing flag source as disabled. */
export function safelyEnabled(read: () => boolean): boolean {
    try { return read(); } catch { return false; }
}

export function bookingEmailsEnabled(read: () => string | undefined =
    () => process.env.BOOKING_EMAIL_NOTIFICATIONS_ENABLED): boolean {
    return safelyEnabled(() => ["true", "on", "1"].includes(read()?.trim().toLowerCase() ?? ""));
}
