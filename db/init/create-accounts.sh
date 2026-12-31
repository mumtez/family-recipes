#!/bin/bash
# Runs once, when the PostgreSQL volume is empty.
# recipes_owner changes the schema and is used only by the migrate command.
# recipes_app is what the site uses: it can read and write rows, nothing else.
set -euo pipefail
: "${RECIPES_OWNER_PASSWORD:?}" "${RECIPES_APP_PASSWORD:?}"

psql --username "$POSTGRES_USER" --dbname postgres --no-psqlrc --quiet \
  --set ON_ERROR_STOP=1 \
  --set owner_password="$RECIPES_OWNER_PASSWORD" \
  --set app_password="$RECIPES_APP_PASSWORD" <<'SQL'
CREATE ROLE recipes_owner LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'owner_password';
CREATE ROLE recipes_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';

CREATE DATABASE recipes OWNER recipes_owner;
REVOKE ALL ON DATABASE recipes, postgres, template1 FROM PUBLIC;
GRANT CONNECT ON DATABASE recipes TO recipes_app;

\connect recipes
ALTER SCHEMA public OWNER TO recipes_owner;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO recipes_app;

SET ROLE recipes_owner;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO recipes_app;
SQL
