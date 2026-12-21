// M2 feedback demo. Capture SMTP on loopback only. No relay or persistent storage.
const { SMTPServer } = require("smtp-server");
const { simpleParser } = require("mailparser");
const { resolve } = require("node:path");
const { stripVTControlCharacters } = require("node:util");

process.chdir(resolve(__dirname, "../../backend"));
process.loadEnvFile(".env");
if (!["localhost", "127.0.0.1", "::1"].includes(process.env.DB_HOST) ||
    process.env.DB_NAME !== "quickbook") {
    throw new Error("Use a local quickbook development database for the demo.");
}
Object.assign(process.env, {
    BOOKING_EMAIL_NOTIFICATIONS_ENABLED: "true",
    SMTP_HOST: "127.0.0.1", SMTP_PORT: "1025", SMTP_SECURE: "false",
    SMTP_FROM: "demo@quickbook.test", SMTP_USER: "", SMTP_PASSWORD: "",
    QUICKBOOK_SERVE_UI: "true", PORT: "3000"
});

const inbox = new SMTPServer({
    disabledCommands: ["AUTH", "STARTTLS"],
    size: 65536,
    onRcptTo(address, session, done) {
        done(address.address.endsWith("@quickbook.test") ? null : new Error("Demo recipients only"));
    },
    onData(stream, session, done) {
        simpleParser(stream, { skipHtmlToText: true, skipTextToHtml: true }).then(mail => {
            if (stream.sizeExceeded) return done(new Error("Message too large"));
            console.log(stripVTControlCharacters(
                "\nLOCAL SMTP RECEIVED\nTo: " + mail.to.text + "\nSubject: " + mail.subject + "\n" + mail.text
            ));
            done();
        }).catch(done);
    }
});
inbox.on("error", error => { console.error(error.message); process.exit(1); });
inbox.listen(1025, "127.0.0.1", () => {
    console.log("Local inbox ready. Open http://localhost:3000 when the API starts.");
    require("../../backend/dist/server.js");
});
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => inbox.close());
