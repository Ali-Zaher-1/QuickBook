import request from "supertest";
import app from "../../src/app";

describe("GET /api/health", () => {

    it("should return HTTP status 200", async () => {
        const response = await request(app)
            .get("/api/health");

        expect(response.status).toBe(200);
    });

    it("should return the expected health status", async () => {
        const response = await request(app)
            .get("/api/health");

        expect(response.body).toEqual({
            status: "ok"
        });
    });

});
