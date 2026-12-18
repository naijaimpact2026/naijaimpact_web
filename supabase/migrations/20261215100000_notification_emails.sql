-- ============================================================================
-- Notification emails (2026-12-15)
--
-- Every new row in public.notifications is also emailed to its recipient
-- through Resend. This migration adds the delivery status and a trigger that
-- tells the web app which rows are new; the app does the sending
-- (lib/email/notification-emails.ts, POST /api/notifications/email).
--
--   email_status  pending → sending → sent | skipped | failed
--                 Existing rows are marked 'skipped' so old notifications are
--                 never emailed. New rows start 'pending'.
--   email_at      when the status last changed
--   email_error   why it was skipped or failed
--
-- The trigger runs once per INSERT statement (a bulk insert of 500 reminders
-- is one HTTP call, not 500) and uses pg_net, which sends after the
-- transaction commits and never blocks or fails the insert.
--
-- AFTER APPLYING, store two Vault secrets (SQL editor, as postgres):
--
--   select vault.create_secret('https://hubnovo.com/api/notifications/email', 'notification_email_url');
--   select vault.create_secret('<NOTIFICATION_EMAIL_SECRET from the app env>', 'notification_email_secret');
--
-- Until both exist the trigger does nothing and rows stay 'pending'; the daily
-- cron /api/cron/notification-emails sends them (up to 3 days old).
-- To change a value later: select vault.update_secret(id, '<new value>') with
-- the id from vault.secrets.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- 1. Delivery status
-- ---------------------------------------------------------------------------
-- Added with default 'skipped' (fills existing rows without a rewrite), then
-- the default becomes 'pending' for new rows.
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS email_status text NOT NULL DEFAULT 'skipped',
  ADD COLUMN IF NOT EXISTS email_at timestamptz,
  ADD COLUMN IF NOT EXISTS email_error text;

ALTER TABLE public.notifications ALTER COLUMN email_status SET DEFAULT 'pending';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.notifications'::regclass AND conname = 'notifications_email_status_check'
  ) THEN
    ALTER TABLE public.notifications
      ADD CONSTRAINT notifications_email_status_check
      CHECK (email_status IN ('pending', 'sending', 'sent', 'skipped', 'failed'));
  END IF;
END $$;

-- The retry cron only looks at unfinished rows.
CREATE INDEX IF NOT EXISTS notifications_email_unfinished_idx
  ON public.notifications (created_at)
  WHERE email_status IN ('pending', 'sending');

-- Users may update only read/status/updated_at (20261016120000); the email
-- columns are written by the service role alone.

-- ---------------------------------------------------------------------------
-- 2. Trigger: hand new pending rows to the web app
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.notifications_email_hook()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url    text;
  v_secret text;
  v_ids    jsonb;
  v_count  int;
  v_chunk  int := 500;
  i        int := 0;
BEGIN
  SELECT decrypted_secret INTO v_url FROM vault.decrypted_secrets WHERE name = 'notification_email_url' LIMIT 1;
  SELECT decrypted_secret INTO v_secret FROM vault.decrypted_secrets WHERE name = 'notification_email_secret' LIMIT 1;
  IF v_url IS NULL OR v_secret IS NULL THEN
    RETURN NULL; -- not configured: rows stay pending for the cron
  END IF;

  SELECT jsonb_agg(to_jsonb(n.id::text)), count(*) INTO v_ids, v_count
  FROM inserted_notifications n
  WHERE n.email_status = 'pending';

  WHILE i < coalesce(v_count, 0) LOOP
    PERFORM net.http_post(
      url := v_url,
      body := jsonb_build_object(
        'notification_ids',
        (SELECT jsonb_agg(e) FROM jsonb_array_elements(v_ids) WITH ORDINALITY AS t(e, ord)
          WHERE ord > i AND ord <= i + v_chunk)
      ),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || v_secret
      ),
      timeout_milliseconds := 10000
    );
    i := i + v_chunk;
  END LOOP;

  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  -- Never fail the insert because of email; the cron picks the rows up.
  RAISE WARNING 'notifications_email_hook: %', SQLERRM;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.notifications_email_hook() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS notifications_email_hook ON public.notifications;

CREATE TRIGGER notifications_email_hook
  AFTER INSERT ON public.notifications
  REFERENCING NEW TABLE AS inserted_notifications
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.notifications_email_hook();
