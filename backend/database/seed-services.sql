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


-- 3. Use Berlin calendar days, including across daylight-saving changes.
-- Only newly inserted slots may receive demo bookings.
WITH examples(day_offset, service_name, starts, status) AS (
    VALUES
        (7, 'Haircut',    TIME '09:00', NULL),
        (7, 'Haircut',    TIME '09:30', 'PENDING'),
        (7, 'Haircut',    TIME '10:00', 'CONFIRMED'),
        (-1,'Haircut',    TIME '10:30', 'COMPLETED'),
        (7, 'Haircut',    TIME '11:00', 'CANCELLED'),
        (7, 'Haircut',    TIME '11:30', NULL),
        (7, 'Beard Trim', TIME '12:00', NULL),
        (8, 'Haircut',    TIME '09:00', NULL)
), demo AS (
    SELECT s.id AS service_id, u.id AS staff_id,
           (CURRENT_DATE + e.day_offset + e.starts) AT TIME ZONE 'Europe/Berlin' AS start_time,
           make_interval(mins => s.duration_minutes) AS duration, e.status
    FROM examples e
    JOIN services s ON s.name = e.service_name
    JOIN users u ON u.email = 'staff@quickbook.test' AND u.role = 'STAFF'
), added AS (
    INSERT INTO availability_slots (service_id, staff_id, start_time, end_time)
    SELECT d.service_id, d.staff_id, d.start_time, d.start_time + d.duration
    FROM demo d
    WHERE NOT EXISTS (
        SELECT 1 FROM availability_slots a
        WHERE a.staff_id = d.staff_id AND a.start_time < d.start_time + d.duration
          AND a.end_time > d.start_time
    )
    ON CONFLICT (staff_id, start_time) DO NOTHING
    RETURNING id, service_id, staff_id, start_time
)
INSERT INTO bookings (customer_id, slot_id, status)
SELECT customer.id, a.id, d.status
FROM added a
JOIN demo d USING (service_id, staff_id, start_time)
JOIN users customer ON customer.email = 'customer@quickbook.test' AND customer.role = 'CUSTOMER'
WHERE d.status IS NOT NULL;

SELECT CURRENT_DATE + 7 AS demo_berlin_date;
COMMIT;
