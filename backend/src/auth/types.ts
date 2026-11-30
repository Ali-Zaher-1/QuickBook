export type UserRole = "CUSTOMER" | "STAFF" | "ADMIN";

export interface AuthUser {
    id: number;
    name: string;
    email: string;
    role: UserRole;
}

export interface AuthRecord extends AuthUser {
    password_hash: string;
}

export interface AuthClaims {
    sub: number;
    name: string;
    email: string;
    role: UserRole;
}
