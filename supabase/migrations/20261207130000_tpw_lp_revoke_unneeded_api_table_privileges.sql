BEGIN;

-- Row-level policies protect SELECT/INSERT/UPDATE/DELETE. They do not protect
-- whole-table operations such as TRUNCATE, REFERENCES, or trigger management.
-- Remove only those non-row privileges from API roles; retain the existing
-- row-level CRUD grants and all service_role privileges.
REVOKE REFERENCES, TRIGGER, TRUNCATE, MAINTAIN
  ON ALL TABLES IN SCHEMA public
  FROM anon, authenticated;

-- The production schema snapshot records these default grants for postgres-
-- owned tables. Do not recreate unsafe non-row privileges on future tables.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE REFERENCES, TRIGGER, TRUNCATE, MAINTAIN ON TABLES
  FROM anon, authenticated;

COMMIT;
