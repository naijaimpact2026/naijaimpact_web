-- ============================================================
-- Migration: 20261216100000_username_changes.sql
-- Description: Self-service username changes.
--   • users.username_changed_at: when the username last changed
--   • username_history: old usernames, so /app/profile/<old> can
--     redirect to the new profile (server-only, read with the
--     service role; old handles aren't exposed to other users)
--   • a trigger that allows one change every 30 days after
--     onboarding, for every client (web, mobile, onboarding page),
--     and records the old username. Picking the first username
--     during onboarding (null / 'user_…' placeholder / not yet
--     onboarded) doesn't count.
--   An admin who needs to rename someone inside the 30 days sets
--   username_changed_at to null first.
--   Safe to re-run.
-- ============================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS username_changed_at timestamptz;

CREATE TABLE IF NOT EXISTS public.username_history (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  old_username  text NOT NULL,
  changed_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS username_history_old_username_idx
  ON public.username_history (old_username, changed_at DESC);

ALTER TABLE public.username_history ENABLE ROW LEVEL SECURITY;

-- Server-only: no policies, no anon/authenticated access.
REVOKE ALL ON public.username_history FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.username_history TO service_role;

CREATE OR REPLACE FUNCTION public.enforce_username_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.username IS NOT DISTINCT FROM OLD.username THEN
    RETURN NEW;
  END IF;

  -- First real username (onboarding): free, and starts no cooldown.
  IF NOT COALESCE(OLD.onboarded, false)
     OR OLD.username IS NULL
     OR OLD.username LIKE 'user\_%' THEN
    RETURN NEW;
  END IF;

  IF OLD.username_changed_at IS NOT NULL
     AND OLD.username_changed_at > now() - interval '30 days' THEN
    RAISE EXCEPTION 'username_cooldown' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.username_history (user_id, old_username) VALUES (OLD.id, lower(OLD.username));
  NEW.username_changed_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_username_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS users_enforce_username_change ON public.users;
CREATE TRIGGER users_enforce_username_change
  BEFORE UPDATE OF username ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.enforce_username_change();
