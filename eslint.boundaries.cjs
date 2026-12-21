const nx = require("@nx/eslint-plugin");
module.exports = [{
    files: ["backend/src/**/*.ts", "frontend/src/**/*.{ts,tsx}"],
    languageOptions: { parser: require("@typescript-eslint/parser") },
    plugins: { "@nx": nx },
    rules: {
        "@nx/enforce-module-boundaries": ["error", {
            depConstraints: [
                { sourceTag: "layer:ui", onlyDependOnLibsWithTags: ["layer:ui"] },
                { sourceTag: "layer:api", onlyDependOnLibsWithTags: ["layer:api"] }
            ]
        }]
    }
}];
