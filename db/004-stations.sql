ALTER TABLE obal_members ADD COLUMN IF NOT EXISTS stations jsonb DEFAULT '{}';
