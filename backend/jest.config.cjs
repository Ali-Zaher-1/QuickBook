const databaseTests = process.env.RUN_DB_TESTS === "1";

module.exports = {
    preset: "ts-jest",
    testEnvironment: "node",
    roots: ["<rootDir>/tests"],
    setupFiles: ["<rootDir>/tests/setup.ts"],

    testMatch: databaseTests
        ? ["**/*.database.test.ts"]
        : ["**/*.test.ts", "!**/*.database.test.ts"],

    clearMocks: true,

    transform: {
        "^.+\\.tsx?$": [
            "ts-jest",
            {
                tsconfig: "tsconfig.test.json"
            }
        ]
    },

    collectCoverageFrom: [
        "src/**/*.ts",
        "!src/server.ts"
    ]
};
