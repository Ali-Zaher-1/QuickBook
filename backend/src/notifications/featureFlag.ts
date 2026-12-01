export function bookingEmailsEnabled(read: () => string | undefined =
    () => process.env.BOOKING_EMAIL_NOTIFICATIONS_ENABLED): boolean {
    try {
        return ["true", "on", "1"].includes(read()?.trim().toLowerCase() ?? "");
    } catch {
        return false;
    }
}
