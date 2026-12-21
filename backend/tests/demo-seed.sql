-- Run with psql in a disposable CI database. Fail closed if this schema exists.
\set ON_ERROR_STOP on
CREATE SCHEMA quickbook_seed_check;
SET search_path TO quickbook_seed_check;
SET TIME ZONE 'Europe/Berlin';
\ir ../database/schema.sql
\ir ../database/seed.sql
\ir ../database/seed-services.sql
\ir ../database/seed-services.sql
DO $$
BEGIN
    IF (SELECT count(*) FROM availability_slots) <> 8
       OR (SELECT count(*) FROM bookings) <> 4
       OR (SELECT count(*) FROM availability_slots WHERE start_time > now()) <> 7
       OR (SELECT count(DISTINCT service_id) FROM availability_slots s
           WHERE s.start_time::date = CURRENT_DATE + 7
             AND NOT EXISTS (SELECT 1 FROM bookings b
                             WHERE b.slot_id = s.id AND b.status <> 'CANCELLED')) <> 2
       OR NOT EXISTS (SELECT 1 FROM bookings b JOIN availability_slots s ON b.slot_id = s.id
                      WHERE b.status = 'COMPLETED' AND s.end_time < now()) THEN
        RAISE EXCEPTION 'Unexpected demo availability or duplicate seed records';
    END IF;
END $$;
RESET search_path;
DROP SCHEMA quickbook_seed_check CASCADE;
