/**
 * NFR3-T01 - Availability Load Test
 *
 * Traceability: NFR3, FR3, US01
 *
 * Requirement:
 * At least 95% of availability requests must finish
 * within 1 second under 50 concurrent users.
 *
 * AI assistance: ChatGPT assisted in drafting
 * this performance test.
 */

import { performance } from "node:perf_hooks";

const BASE_URL = "http://localhost:3000";
const CONCURRENT_USERS = 50;
const REQUESTS_PER_USER = 20;
const TARGET_MS = 1000;
const REQUIRED_PERCENTAGE = 95;
const TIMEOUT_MS = 10000;

// Match the development seed on the day it is run, even across DST.
const berlinDay = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit"
}).format(new Date());
const demoDay = new Date(berlinDay + "T00:00:00Z");
demoDay.setUTCDate(demoDay.getUTCDate() + 7);
const testDate = process.argv[2] ?? demoDay.toISOString().slice(0, 10);

async function getActiveServices() {
    const response = await fetch(
        `${BASE_URL}/api/services`,
        { signal: AbortSignal.timeout(TIMEOUT_MS) }
    );

    if (!response.ok) {
        throw new Error(
            `Unable to retrieve services: HTTP ${response.status}`
        );
    }

    const data = await response.json();

    if (!Array.isArray(data.services) ||
        data.services.length === 0) {
        throw new Error("No active services found");
    }

    return data.services;
}

async function measureRequest(url) {
    const startedAt = performance.now();

    try {
        const response = await fetch(url, {
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });

        const data = await response.json();

        const successful =
            response.status === 200 &&
            Array.isArray(data.slots);

        return {
            duration: performance.now() - startedAt,
            successful
        };
    } catch {
        return {
            duration: performance.now() - startedAt,
            successful: false
        };
    }
}

async function simulateUser(userId, urls) {
    const results = [];

    for (let request = 0;
        request < REQUESTS_PER_USER;
        request++) {

        const url =
            urls[(userId + request) % urls.length];

        const result = await measureRequest(url);

        results.push(result);
    }

    return results;
}

function percentile(sortedValues, percentage) {
    const index =
        Math.ceil(
            (percentage / 100) * sortedValues.length
        ) - 1;

    return sortedValues[index];
}

function summarize(results, elapsedMs) {
    const durations = results
        .map(result => result.duration)
        .sort((a, b) => a - b);

    const successful = results.filter(
        result => result.successful
    ).length;

    const failed = results.length - successful;

    const withinTarget = results.filter(
        result =>
            result.successful &&
            result.duration <= TARGET_MS
    ).length;

    const percentage =
        (withinTarget / results.length) * 100;

    const average =
        durations.reduce(
            (sum, duration) => sum + duration,
            0
        ) / durations.length;

    const passed =
        percentage >= REQUIRED_PERCENTAGE &&
        failed === 0;

    console.table({
        "Test ID": "NFR3-T01",
        "Test date": testDate,
        "Concurrent users": CONCURRENT_USERS,
        "Requests per user": REQUESTS_PER_USER,
        "Total requests": results.length,
        "Successful requests": successful,
        "Failed requests": failed,
        "Minimum (ms)": durations[0].toFixed(2),
        "Average (ms)": average.toFixed(2),
        "Median (ms)": percentile(durations, 50).toFixed(2),
        "P95 (ms)": percentile(durations, 95).toFixed(2),
        "Maximum (ms)": durations.at(-1).toFixed(2),
        "Within 1000 ms": withinTarget,
        "Within target (%)": percentage.toFixed(2),
        "Total duration (s)": (elapsedMs / 1000).toFixed(2),
        "Requests per second":
            (results.length / (elapsedMs / 1000)).toFixed(2),
        "NFR3 result": passed ? "PASS" : "FAIL"
    });

    return passed;
}

async function main() {
    const services = await getActiveServices();

    const urls = services.map(service =>
        `${BASE_URL}/api/services/${service.id}/slots?` +
        new URLSearchParams({ date: testDate })
    );

    console.log("NFR3 Availability Load Test");
    console.log("Executed at:", new Date().toISOString());
    console.log("Node.js version:", process.version);
    console.log("Services:", services.map(s => s.name));
    console.log("Appointment date:", testDate);

    // Preflight and warm-up requests.
    // These are excluded from measured results.
    for (const url of urls) {
        const response = await fetch(url, {
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });

        if (!response.ok) {
            throw new Error(
                `Preflight failed: HTTP ${response.status}`
            );
        }

        const data = await response.json();

        if (!Array.isArray(data.slots) ||
            data.slots.length === 0) {
            throw new Error(
                `No available test slots for ${url}`
            );
        }
    }

    console.log("Preflight passed.");
    console.log("Starting 50 concurrent users...");

    const startedAt = performance.now();

    const userResults = await Promise.all(
        Array.from(
            { length: CONCURRENT_USERS },
            (_, userId) => simulateUser(userId, urls)
        )
    );

    const elapsedMs = performance.now() - startedAt;

    const results = userResults.flat();

    const passed = summarize(results, elapsedMs);

    if (!passed) {
        process.exitCode = 1;
    }
}

main().catch(error => {
    console.error("Load test could not run:", error.message);
    process.exitCode = 1;
});
