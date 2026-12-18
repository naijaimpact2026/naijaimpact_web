-- ============================================================================
-- Email notification switch (2026-12-18)
--
-- users.notifications_email turns every notification email off or on for one
-- user. It is set from Settings → Alerts, the preferences panel on
-- /app/notifications, and the unsubscribe link in each email (one-click
-- from the mail app, or the /unsubscribe page). In-app notifications and
-- pop-ups are not affected, and the four topic switches
-- (notifications_follows, …) still apply on top of it.
--
-- Apply together with 20261215100000_notification_emails.sql: the sender
-- (lib/email/notification-emails.ts) reads this column.
--
-- Users may change it on their own row, like the topic switches. It is not
-- added to the columns other signed-in users can read (20261016120000); the
-- app reads it with the service role.
-- ============================================================================

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS notifications_email boolean NOT NULL DEFAULT true;

GRANT UPDATE (notifications_email) ON public.users TO authenticated;
