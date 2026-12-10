-- NULL represents an explicitly authorized, single-use activation with no deadline.
-- Password recovery and bootstrap retain their existing expiration policies.
ALTER TABLE obal_invites ALTER COLUMN expires_at DROP NOT NULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'obal_invites_permanent_activation_only'
      AND conrelid = 'obal_invites'::regclass
  ) THEN
    ALTER TABLE obal_invites ADD CONSTRAINT obal_invites_permanent_activation_only
      CHECK (expires_at IS NOT NULL OR kind = 'activate');
  END IF;
END $$;
