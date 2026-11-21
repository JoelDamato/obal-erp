-- OBAL development database. SQL parameters and TLS are used by the server.
CREATE TABLE IF NOT EXISTS obal_state (
 id text PRIMARY KEY CHECK(id='main'), revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 payload jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS obal_snapshots (
 revision integer PRIMARY KEY, payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS obal_requests (
 request_id uuid PRIMARY KEY, payload_hash text NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS obal_fiscal_jobs (
 id uuid PRIMARY KEY, sale_id text NOT NULL, company text NOT NULL, environment text NOT NULL CHECK(environment IN ('simulation','homologation','production')),
 status text NOT NULL CHECK(status IN ('queued','processing','unknown','rejected','authorized','blocked')),
 request jsonb NOT NULL, response jsonb, attempts jsonb NOT NULL DEFAULT '[]', updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company,sale_id,environment)
);
CREATE INDEX IF NOT EXISTS obal_fiscal_pending ON obal_fiscal_jobs(company,updated_at) WHERE status<>'authorized';
CREATE TABLE IF NOT EXISTS obal_fiscal_simulator (
 job_id uuid PRIMARY KEY REFERENCES obal_fiscal_jobs(id), receipt jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS obal_catalog_suggestions (
 id uuid PRIMARY KEY, company text NOT NULL, payload jsonb NOT NULL, status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now()
);
