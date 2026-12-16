-- ControlMatrix database bootstrap (run once, as a PostgreSQL superuser).
--
-- Creates two roles following least privilege:
--   controlmatrix_migrator : owns the schema, runs migrations (DDL)
--   controlmatrix_app      : runtime role used by the API (DML only)
--
-- Passwords are supplied as psql variables, never stored in this file:
--   psql -U postgres -v migrator_password='...' -v app_password='...' -f bootstrap.sql
--
-- TODO(security): in production enforce TLS (hostssl in pg_hba.conf) and
-- client-certificate (mTLS) authentication for both roles.

\set ON_ERROR_STOP on

SELECT format('CREATE ROLE controlmatrix_migrator LOGIN PASSWORD %L', :'migrator_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'controlmatrix_migrator') \gexec

SELECT format('CREATE ROLE controlmatrix_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'controlmatrix_app') \gexec

SELECT 'CREATE DATABASE controlmatrix OWNER controlmatrix_migrator'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'controlmatrix') \gexec

\connect controlmatrix

REVOKE ALL ON DATABASE controlmatrix FROM PUBLIC;
GRANT CONNECT ON DATABASE controlmatrix TO controlmatrix_app;
-- Prisma migrate needs to create a temporary shadow database in dev only.
-- TODO(security): do not grant CREATEDB to the migrator in production.
ALTER ROLE controlmatrix_migrator CREATEDB;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO controlmatrix_migrator;
GRANT USAGE ON SCHEMA public TO controlmatrix_app;

-- Every table/sequence the migrator creates is usable (DML only) by the app role.
ALTER DEFAULT PRIVILEGES FOR ROLE controlmatrix_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO controlmatrix_app;
ALTER DEFAULT PRIVILEGES FOR ROLE controlmatrix_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO controlmatrix_app;
