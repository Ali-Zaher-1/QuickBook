-- QuickBook development data
-- Requirements: FR2, FR3
-- Execute only against a development database.
-- Requires Member 1's demo user seed.
-- AI assistance: ChatGPT assisted in drafting this script.

BEGIN;

SET LOCAL TIME ZONE 'Europe/Berlin';

-- 1. Verify that the required demo users exist.

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM users
        WHERE email = 'staff@quickbook.test'
            AND role = 'STAFF'
    ) OR NOT EXISTS (
        SELECT 1
        FROM users
        WHERE email = 'customer@quickbook.test'
            AND role = 'CUSTOMER'
    ) THEN
        RAISE EXCEPTION
            'Run the demo user seed before seed-services.sql';
    END IF;
END $$;


-- 2. Insert active and inactive services.

INSERT INTO services (
    name,
    description,
    duration_minutes,
    price,
    is_active
)
SELECT
    data.name,
    data.description,
    data.duration_minutes,
    data.price,
    data.is_active
FROM (
    VALUES
        (
            'Haircut',
            'Standard haircut',
            30,
            15.00,
            TRUE
        ),
        (
            'Beard Trim',
            'Professional beard trimming',
            15,
            8.00,
            TRUE
        ),
        (
            'Hair Coloring',
            'Professional hair coloring',
            60,
            40.00,
            FALSE
        )
) AS data (
    name,
    description,
    duration_minutes,
    price,
    is_active
)
WHERE NOT EXISTS (
    SELECT 1
    FROM services s
    WHERE s.name = data.name
);


-- 3. Insert appointment slots.

INSERT INTO availability_slots (
    service_id,
    staff_id,
    start_time,
    end_time
)
SELECT
    s.id,
    u.id,
    data.start_time,
    data.end_time
FROM (
    VALUES
        (
            'Haircut',
            '2026-12-10 09:00:00+01'::TIMESTAMPTZ,
            '2026-12-10 09:30:00+01'::TIMESTAMPTZ
        ),
        (
            'Haircut',
            '2026-12-10 09:30:00+01'::TIMESTAMPTZ,
            '2026-12-10 10:00:00+01'::TIMESTAMPTZ
        ),
        (
            'Haircut',
            '2026-12-10 10:00:00+01'::TIMESTAMPTZ,
            '2026-12-10 10:30:00+01'::TIMESTAMPTZ
        ),
        (
            'Haircut',
            '2026-12-10 10:30:00+01'::TIMESTAMPTZ,
            '2026-12-10 11:00:00+01'::TIMESTAMPTZ
        ),
        (
            'Haircut',
            '2026-12-10 11:00:00+01'::TIMESTAMPTZ,
            '2026-12-10 11:30:00+01'::TIMESTAMPTZ
        ),
        (
            'Haircut',
            '2026-12-10 11:30:00+01'::TIMESTAMPTZ,
            '2026-12-10 12:00:00+01'::TIMESTAMPTZ
        ),
        (
            'Beard Trim',
            '2026-12-10 12:00:00+01'::TIMESTAMPTZ,
            '2026-12-10 12:15:00+01'::TIMESTAMPTZ
        ),
        (
            'Haircut',
            '2026-12-11 09:00:00+01'::TIMESTAMPTZ,
            '2026-12-11 09:30:00+01'::TIMESTAMPTZ
        )
) AS data (
    service_name,
    start_time,
    end_time
)
JOIN services s
    ON s.name = data.service_name
JOIN users u
    ON u.email = 'staff@quickbook.test'
    AND u.role = 'STAFF'
ON CONFLICT (staff_id, start_time) DO NOTHING;


-- 4. Insert bookings for availability testing.

INSERT INTO bookings (
    customer_id,
    slot_id,
    status
)
SELECT
    customer.id,
    slot.id,
    data.status
FROM (
    VALUES
        (
            '2026-12-10 09:30:00+01'::TIMESTAMPTZ,
            'PENDING'
        ),
        (
            '2026-12-10 10:00:00+01'::TIMESTAMPTZ,
            'CONFIRMED'
        ),
        (
            '2026-12-10 10:30:00+01'::TIMESTAMPTZ,
            'COMPLETED'
        ),
        (
            '2026-12-10 11:00:00+01'::TIMESTAMPTZ,
            'CANCELLED'
        )
) AS data (start_time, status)
JOIN availability_slots slot
    ON slot.start_time = data.start_time
JOIN services s
    ON s.id = slot.service_id
    AND s.name = 'Haircut'
JOIN users staff
    ON staff.id = slot.staff_id
    AND staff.email = 'staff@quickbook.test'
JOIN users customer
    ON customer.email = 'customer@quickbook.test'
    AND customer.role = 'CUSTOMER'
WHERE NOT EXISTS (
    SELECT 1
    FROM bookings b
    WHERE b.slot_id = slot.id
);

COMMIT;
