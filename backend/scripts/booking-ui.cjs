// US01–03. Run against compiled React and Express with a fresh PostgreSQL schema.
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readFile } = require("node:fs/promises");
const { once } = require("node:events");
const { join } = require("node:path");
const { chromium } = require("playwright-core");

const url = new URL(process.env.QUICKBOOK_BOOKINGS_TEST_DATABASE_URL);
assert(["localhost", "127.0.0.1"].includes(url.hostname), "Use a local test database");
const schema = "booking_ui_" + randomUUID().replaceAll("-", "");
Object.assign(process.env, {
    DB_HOST: url.hostname, DB_PORT: url.port || "5432",
    DB_NAME: decodeURIComponent(url.pathname.slice(1)),
    DB_USER: decodeURIComponent(url.username), DB_PASSWORD: decodeURIComponent(url.password),
    PGOPTIONS: "-c search_path=" + schema,
    QUICKBOOK_SERVE_UI: "true", JWT_SECRET: randomUUID()
});
const pool = require("../dist/config/database").default;
const app = require("../dist/app").default;

async function exercise(page, origin, date) {
    const button = name => page.getByRole("button", { name, exact: true });
    const slot = button("09:00 – 09:30");
    async function showSlots() {
        await button("Services").click();
        await page.getByRole("button", { name: /^Haircut/ }).click();
        await page.getByLabel("Appointment date").fill(date);
    }

    await page.goto(origin);
    await page.getByLabel("Email").fill("customer@quickbook.test");
    await page.getByLabel("Password").fill("customer123");
    await button("Login").click();
    await showSlots();
    await slot.click();
    await button("Book appointment").click();
    await page.getByText("Appointment booked. Your reference is #1.", { exact: true }).waitFor();
    const card = page.getByRole("listitem").filter({ hasText: "Booking #1" });
    await card.getByText("Pending confirmation").waitFor();
    await showSlots();
    await page.getByText("No available slots for this date.").waitFor();
    await button("My Bookings").click();
    await button("Cancel booking #1").click();
    await card.getByText("Cancelled", { exact: true }).waitFor();
    assert.equal(await button("Cancel booking #1").count(), 0);
    await showSlots();
    await slot.waitFor();
    assert(await slot.isEnabled());

    // Cancelling immediately after rebooking must clear the creation banner.
    await slot.click();
    await button("Book appointment").click();
    const banner = page.getByText("Appointment booked. Your reference is #2.", { exact: true });
    await banner.waitFor();
    await button("Cancel booking #2").click();
    await page.getByText("Booking #2 cancelled.", { exact: true }).waitFor();
    assert.equal(await banner.count(), 0);

    // Keep the reservation real. Only the subsequent history read fails.
    await showSlots();
    await slot.click();
    await page.route("**/api/bookings/me", route => route.fulfill({
        status: 500, json: { error: { code: "INTERNAL_SERVER_ERROR", message: "History unavailable" } }
    }));
    const created = page.waitForResponse(response =>
        response.url() === origin + "/api/bookings" && response.request().method() === "POST");
    await button("Book appointment").click();
    const response = await created;
    assert.equal(response.status(), 201);
    const { booking } = await response.json();
    await page.getByRole("alert").filter({ hasText: "History unavailable" }).waitFor();
    await page.getByText("Appointment booked. Your reference is #" + booking.id + ".", {
        exact: true
    }).waitFor();
    console.log("PASS successful booking reference survives a failed history request");
}

async function run() {
    let server, browser, created = false;
    try {
        await pool.query(`CREATE SCHEMA "${schema}"`);
        created = true;
        const check = await pool.query("SELECT current_schema()");
        assert.equal(check.rows[0].current_schema, schema);
        for (const file of ["schema.sql", "seed.sql"]) {
            await pool.query(await readFile(join(__dirname, "../database", file), "utf8"));
        }
        await pool.query(`INSERT INTO services (name, description, duration_minutes, price)
            VALUES ('Haircut', 'Standard', 30, 15)`);
        const { rows } = await pool.query(`
            WITH fixture AS (
                SELECT ((now() AT TIME ZONE 'Europe/Berlin')::date + 2 + time '09:00')
                    AT TIME ZONE 'Europe/Berlin' AS start
            )
            INSERT INTO availability_slots (service_id, staff_id, start_time, end_time)
            SELECT 1, users.id, start, start + interval '30 minutes'
            FROM users CROSS JOIN fixture WHERE role = 'STAFF'
            RETURNING to_char(start_time AT TIME ZONE 'Europe/Berlin', 'YYYY-MM-DD') AS date`);
        server = app.listen(0, "127.0.0.1");
        await once(server, "listening");
        browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
        const page = await browser.newPage();
        page.setDefaultTimeout(10000);
        await exercise(page, "http://127.0.0.1:" + server.address().port, rows[0].date);
        console.log("PASS booking UI, occupied slot hidden and cancelled slot available");
    } finally {
        await browser?.close();
        server?.close();
        try {
            if (created) await pool.query(`DROP SCHEMA "${schema}" CASCADE`);
        } finally {
            await pool.end();
        }
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
