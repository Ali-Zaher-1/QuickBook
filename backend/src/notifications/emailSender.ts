import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import type { BookingEmail, EmailSender } from "./notificationService";

export class SmtpEmailSender implements EmailSender {
    private transport?: Transporter;
    private from?: string;

    constructor(private readonly env: NodeJS.ProcessEnv = process.env) {}

    async send(email: BookingEmail): Promise<void> {
        if (!this.transport) {
            const { SMTP_HOST: host, SMTP_FROM: from, SMTP_USER: user, SMTP_PASSWORD: pass } = this.env;
            const port = Number(this.env.SMTP_PORT ?? "587");
            if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535 || Boolean(user) !== Boolean(pass)) {
                throw new Error("Configure SMTP_HOST, SMTP_FROM, a valid SMTP_PORT and paired SMTP credentials");
            }
            this.from = from;
            this.transport = nodemailer.createTransport({
                host, port, secure: this.env.SMTP_SECURE === "true",
                ...(user && pass ? { auth: { user, pass } } : {}),
                connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 10000
            });
        }
        await this.transport.sendMail({ from: this.from, ...email });
    }
}
