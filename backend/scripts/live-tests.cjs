// Run from backend. Keep the password out of command history and process arguments.
const { readFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const { parse } = require("dotenv");
const cfg = parse(readFileSync(".env.test"));
if (!["localhost", "127.0.0.1"].includes(cfg.TEST_DB_HOST) ||
    !/^\d+$/.test(cfg.TEST_DB_PORT || "") || cfg.TEST_DB_NAME !== "quickbook_test" ||
    cfg.TEST_DB_USER !== "quickbook_test_app" || !cfg.TEST_DB_PASSWORD) {
    throw new Error("Expected local quickbook_test as quickbook_test_app in .env.test");
}
const url = new URL("postgresql://127.0.0.1/quickbook_test");
url.hostname = cfg.TEST_DB_HOST;
url.port = cfg.TEST_DB_PORT;
url.username = cfg.TEST_DB_USER;
url.password = cfg.TEST_DB_PASSWORD;
const env = { ...process.env, QUICKBOOK_BOOKINGS_TEST_DATABASE_URL: url.href,
    QUICKBOOK_STAFF_TEST_DATABASE_URL: url.href };
for (const mode of ["0", "1"]) {
    console.log(mode === "0" ? "Standard including booking database tests" : "Services and staff database suites");
    const result = spawnSync(process.execPath, [require.resolve("jest/bin/jest"), "--runInBand", "--verbose"],
        { stdio: "inherit", env: { ...env, RUN_DB_TESTS: mode } });
    if (result.status !== 0) process.exit(result.status ?? 1);
}
