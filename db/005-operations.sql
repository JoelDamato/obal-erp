CREATE TABLE IF NOT EXISTS obal_migration_batches (
 id uuid PRIMARY KEY, company text NOT NULL, created_by text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), revision bigint NOT NULL,
 state text NOT NULL DEFAULT 'preview', fingerprint text NOT NULL, source text NOT NULL,
 cutover_date date NOT NULL, payload jsonb NOT NULL, report jsonb NOT NULL,
 applied_at timestamptz, applied_by text, result jsonb,
 UNIQUE(company,fingerprint)
);
CREATE INDEX IF NOT EXISTS obal_migration_company_date ON obal_migration_batches(company,created_at DESC);
CREATE TABLE IF NOT EXISTS obal_operational_events (
 id uuid PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), kind text NOT NULL,
 actor_id text, company text, request_id uuid, code text NOT NULL,
 duration_ms integer, resolved_at timestamptz, resolved_by text, resolution text
);
CREATE INDEX IF NOT EXISTS obal_events_open_date ON obal_operational_events(at DESC) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS obal_events_date ON obal_operational_events(at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS obal_client_event_once ON obal_operational_events(actor_id,request_id) WHERE kind='client-pending';
CREATE TABLE IF NOT EXISTS obal_attachments (
 id uuid PRIMARY KEY, company text NOT NULL, mime text NOT NULL,
 sha256 text NOT NULL, data bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company,sha256)
);
CREATE TABLE IF NOT EXISTS obal_history_chunks (
 key text PRIMARY KEY, collection text NOT NULL CHECK(collection IN ('sales','movements','audit')),
 rows jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
