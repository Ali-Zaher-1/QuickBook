import bcrypt from "bcryptjs";
import { AuthRepository } from "../../src/auth/authRepository";
import { AuthService } from "../../src/auth/authService";
import { ApiError } from "../../src/common/apiError";

describe("AuthService", () => {
    it("returns a token and public user data for valid credentials", async () => {
        const passwordHash = await bcrypt.hash("customer123", 10);
        const repository = {
            findByEmail: jest.fn().mockResolvedValue({
                id: 1,
                name: "Demo Customer",
                email: "customer@quickbook.test",
                password_hash: passwordHash,
                role: "CUSTOMER"
            })
        } as unknown as AuthRepository;
        const service = new AuthService(repository, "unit-test-secret");

        const result = await service.login(
            "customer@quickbook.test",
            "customer123"
        );

        expect(result.token).toEqual(expect.any(String));
        expect(result.user).toEqual({
            id: 1,
            name: "Demo Customer",
            email: "customer@quickbook.test",
            role: "CUSTOMER"
        });
    });

    it("rejects an unknown email with HTTP 401 semantics", async () => {
        const repository = {
            findByEmail: jest.fn().mockResolvedValue(null)
        } as unknown as AuthRepository;
        const service = new AuthService(repository, "unit-test-secret");

        await expect(
            service.login("missing@quickbook.test", "password")
        ).rejects.toMatchObject<Partial<ApiError>>({
            statusCode: 401,
            code: "INVALID_CREDENTIALS",
            message: "Invalid email or password"
        });
    });

    it("rejects an incorrect password", async () => {
        const passwordHash = await bcrypt.hash("correct-password", 10);
        const repository = {
            findByEmail: jest.fn().mockResolvedValue({
                id: 2,
                name: "Demo Staff",
                email: "staff@quickbook.test",
                password_hash: passwordHash,
                role: "STAFF"
            })
        } as unknown as AuthRepository;
        const service = new AuthService(repository, "unit-test-secret");

        await expect(
            service.login("staff@quickbook.test", "wrong-password")
        ).rejects.toMatchObject<Partial<ApiError>>({
            statusCode: 401,
            code: "INVALID_CREDENTIALS"
        });
    });
});
