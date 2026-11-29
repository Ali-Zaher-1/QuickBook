BEGIN;

-- 1. Users

CREATE TABLE users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,

    role VARCHAR(20) NOT NULL
        CHECK (role IN ('CUSTOMER', 'STAFF', 'ADMIN'))
);


-- 2. Services

CREATE TABLE services (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,

    duration_minutes INTEGER NOT NULL
        CHECK (duration_minutes > 0),

    price NUMERIC(10, 2) NOT NULL
        CHECK (price >= 0),

    is_active BOOLEAN NOT NULL DEFAULT TRUE
);


-- 3. Availability slots

CREATE TABLE availability_slots (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    service_id INTEGER NOT NULL
        REFERENCES services(id),

    staff_id INTEGER NOT NULL
        REFERENCES users(id),

    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,

    CHECK (end_time > start_time),

    UNIQUE (staff_id, start_time)
);


-- 4. Bookings

CREATE TABLE bookings (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    customer_id INTEGER NOT NULL
        REFERENCES users(id),

    slot_id INTEGER NOT NULL
        REFERENCES availability_slots(id),

    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (
            status IN (
                'PENDING',
                'CONFIRMED',
                'COMPLETED',
                'CANCELLED'
            )
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- 5. Prevent double booking

CREATE UNIQUE INDEX unique_reserved_slot
ON bookings (slot_id)
WHERE status <> 'CANCELLED';


-- 6. Availability query performance

CREATE INDEX idx_slots_service_start
ON availability_slots (service_id, start_time);

COMMIT;
