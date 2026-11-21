ALTER TABLE obal_invites ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'activate';
ALTER TABLE obal_invites ADD COLUMN IF NOT EXISTS target_user text;
CREATE TABLE IF NOT EXISTS obal_rate_limits (key text PRIMARY KEY, attempts integer NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS obal_maintenance (id text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(), detail jsonb NOT NULL DEFAULT '{}');
CREATE INDEX IF NOT EXISTS obal_command_actor_date ON obal_commands(actor_id,created_at DESC);
CREATE INDEX IF NOT EXISTS obal_suggestion_pending ON obal_catalog_suggestions(company,created_at) WHERE status='pending';
