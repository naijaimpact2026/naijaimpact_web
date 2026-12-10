-- ============================================================================
-- Wallet safety + withdrawal payouts (2026-12-08)
-- docs/wallet-recovery-plan.md: safety rules 1 and 4, Phase 3.
--
--   1. A balance can never go below zero (CHECK on user_wallet).
--   2. Every balance change is logged (wallet_balance_log), whoever makes it.
--   3. Withdrawal payouts: automatic (Paystack Transfers) and by an admin.
--      The withdrawal row in `transactions` keeps the status the balance
--      depends on; withdrawal_payouts holds the payout details, and
--      withdrawal_actions records who did what.
--
--        pending ──claim──▶ processing ──complete──▶ success
--           │                  │  └──unclaim──▶ pending (back in the admin queue)
--           │                  └──fail──▶ failed (hold refunded)
--           ├──complete (paid outside the app)──▶ success
--           └──fail (rejected)──▶ failed (hold refunded)
--        success ──fail with p_reversal──▶ reversed (hold refunded; Paystack reversed it)
--
--      Each step locks the row and only acts from the expected state, so a
--      repeated or late call (webhook retry, cron, two admins) does nothing.
--
-- Needs 20261208100000 (transaction_status 'processing') applied first.
-- Production check on 2026-12-08: no negative balances, so the CHECK validates.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Balance never below zero
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conrelid = 'public.user_wallet'::regclass AND conname = 'user_wallet_balance_nonnegative') THEN
    ALTER TABLE public.user_wallet
      ADD CONSTRAINT user_wallet_balance_nonnegative CHECK (balance IS NULL OR balance >= 0);
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 2. Balance change log
--    ref: set by the functions below (set_config('wallet.ref', …, true)) so a
--    log row points at its ledger row; null when something else changed it.
--    db_role / auth_id: who was connected (service_role, authenticated + uid).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wallet_balance_log (
  id           bigserial PRIMARY KEY,
  user_id      uuid NOT NULL,
  old_balance  numeric(14, 2),
  new_balance  numeric(14, 2),
  delta        numeric(14, 2) NOT NULL,
  ref          text,
  db_role      text,
  auth_id      text,
  txid         bigint NOT NULL DEFAULT txid_current(),
  changed_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wallet_balance_log_user_idx ON public.wallet_balance_log (user_id, changed_at DESC);

ALTER TABLE public.wallet_balance_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wallet_balance_log FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.log_wallet_balance_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.balance IS NOT DISTINCT FROM OLD.balance THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'INSERT' AND coalesce(NEW.balance, 0) = 0 THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.wallet_balance_log (user_id, old_balance, new_balance, delta, ref, db_role, auth_id)
  VALUES (
    NEW.user_id,
    CASE WHEN TG_OP = 'UPDATE' THEN OLD.balance END,
    NEW.balance,
    coalesce(NEW.balance, 0) - CASE WHEN TG_OP = 'UPDATE' THEN coalesce(OLD.balance, 0) ELSE 0 END,
    nullif(current_setting('wallet.ref', true), ''),
    -- The role the caller connected as; SECURITY DEFINER doesn't change this setting.
    nullif(current_setting('role', true), 'none'),
    nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub'
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS user_wallet_balance_log ON public.user_wallet;
CREATE TRIGGER user_wallet_balance_log
  AFTER INSERT OR UPDATE OF balance ON public.user_wallet
  FOR EACH ROW EXECUTE FUNCTION public.log_wallet_balance_change();

-- ---------------------------------------------------------------------------
-- 3. Payout tables (service role only)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.withdrawal_payouts (
  ref                 text PRIMARY KEY,            -- transactions.ref of the withdrawal (WTH-…)
  user_id             uuid NOT NULL,
  amount_kobo         bigint NOT NULL CHECK (amount_kobo > 0),
  method              text CHECK (method IN ('paystack', 'manual')),
  transfer_reference  text UNIQUE,                 -- reference sent to Paystack (lowercase)
  transfer_code       text,
  recipient_code      text,
  external_reference  text,                        -- bank / dashboard reference for manual payouts
  queue_reason        text,                        -- why it waits for an admin
  last_error          text,
  attempts            integer NOT NULL DEFAULT 0,
  claimed_at          timestamptz,
  last_checked_at     timestamptz,
  settled_at          timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS withdrawal_payouts_user_idx ON public.withdrawal_payouts (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.withdrawal_actions (
  id          bigserial PRIMARY KEY,
  ref         text NOT NULL,
  actor_id    uuid,                                -- null = the system (auto payout, webhook, cron)
  action      text NOT NULL,
  note        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS withdrawal_actions_ref_idx ON public.withdrawal_actions (ref, created_at);

-- Paystack transfer recipients, reused for the same bank account.
CREATE TABLE IF NOT EXISTS public.payout_recipients (
  user_id         uuid NOT NULL,
  bank_code       text NOT NULL,
  account_number  text NOT NULL,
  account_name    text,
  recipient_code  text NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, bank_code, account_number)
);

ALTER TABLE public.withdrawal_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.withdrawal_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payout_recipients  ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.withdrawal_payouts, public.withdrawal_actions, public.payout_recipients FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. State functions
-- ---------------------------------------------------------------------------

-- Lock a withdrawal row and make sure it has a payouts row. Internal.
CREATE OR REPLACE FUNCTION public._withdrawal_lock(p_ref text)
RETURNS TABLE (tx_id uuid, user_id uuid, amount double precision, status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT t.id, t.user_id, t.amount, t.status::text
  FROM public.transactions t
  WHERE t.ref = p_ref AND t.type::text = 'withdrawal'
  FOR UPDATE;
  IF FOUND THEN
    INSERT INTO public.withdrawal_payouts (ref, user_id, amount_kobo)
    SELECT t.ref, t.user_id, round(t.amount * 100)::bigint
    FROM public.transactions t
    WHERE t.ref = p_ref AND t.type::text = 'withdrawal'
    ON CONFLICT (ref) DO NOTHING;
  END IF;
END;
$$;

-- pending → processing, before a Paystack transfer is started.
-- Returns 'claimed' | 'not_pending' | 'not_found'.
CREATE OR REPLACE FUNCTION public.withdrawal_claim(p_ref text, p_actor uuid, p_transfer_reference text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v record;
BEGIN
  SELECT * INTO v FROM public._withdrawal_lock(p_ref);
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v.status <> 'pending' THEN RETURN 'not_pending'; END IF;

  UPDATE public.transactions SET status = 'processing' WHERE id = v.tx_id;
  UPDATE public.withdrawal_payouts
  SET method = 'paystack', transfer_reference = p_transfer_reference, attempts = attempts + 1,
      claimed_at = now(), last_error = NULL, updated_at = now()
  WHERE ref = p_ref;
  INSERT INTO public.withdrawal_actions (ref, actor_id, action, note)
  VALUES (p_ref, p_actor, 'claimed', CASE WHEN p_actor IS NULL THEN 'auto payout' ELSE 'admin approved' END);
  RETURN 'claimed';
END;
$$;

-- processing → pending: the transfer was not started (or Paystack has no
-- record of it), so the request goes back to the admin queue. No money moves.
-- Returns 'queued' | 'not_processing' | 'not_found'.
CREATE OR REPLACE FUNCTION public.withdrawal_unclaim(p_ref text, p_actor uuid, p_reason text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v record;
BEGIN
  SELECT * INTO v FROM public._withdrawal_lock(p_ref);
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v.status <> 'processing' THEN RETURN 'not_processing'; END IF;

  UPDATE public.transactions SET status = 'pending' WHERE id = v.tx_id;
  UPDATE public.withdrawal_payouts
  SET queue_reason = p_reason, last_error = p_reason, transfer_reference = NULL, transfer_code = NULL,
      claimed_at = NULL, updated_at = now()
  WHERE ref = p_ref;
  INSERT INTO public.withdrawal_actions (ref, actor_id, action, note) VALUES (p_ref, p_actor, 'returned_to_queue', p_reason);
  RETURN 'queued';
END;
$$;

-- pending | processing → success. The hold was taken when the request was
-- made, so the balance does not change.
-- Returns 'completed' | 'already_completed' | 'not_completable' | 'not_found'.
CREATE OR REPLACE FUNCTION public.withdrawal_complete(
  p_ref text, p_actor uuid, p_method text, p_external_reference text, p_note text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v record;
BEGIN
  IF p_method NOT IN ('paystack', 'manual') THEN RAISE EXCEPTION 'Unknown payout method'; END IF;
  SELECT * INTO v FROM public._withdrawal_lock(p_ref);
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v.status = 'success' THEN RETURN 'already_completed'; END IF;
  IF v.status NOT IN ('pending', 'processing') THEN RETURN 'not_completable'; END IF;
  -- A transfer in flight can only be completed by Paystack's answer.
  IF v.status = 'processing' AND p_method = 'manual' THEN RETURN 'not_completable'; END IF;

  UPDATE public.transactions SET status = 'success' WHERE id = v.tx_id;
  UPDATE public.withdrawal_payouts
  SET method = p_method, external_reference = coalesce(p_external_reference, external_reference),
      queue_reason = NULL, last_error = NULL, settled_at = now(), updated_at = now()
  WHERE ref = p_ref;
  INSERT INTO public.withdrawal_actions (ref, actor_id, action, note)
  VALUES (p_ref, p_actor, CASE WHEN p_method = 'manual' THEN 'marked_paid' ELSE 'paid' END, p_note);
  RETURN 'completed';
END;
$$;

-- pending | processing → failed, and the hold goes back to the balance.
-- With p_reversal, also success → reversed (Paystack reversed a paid transfer).
-- The refund happens once: a second call finds the row already failed.
-- Returns 'refunded' | 'already_refunded' | 'not_refundable' | 'not_found'.
CREATE OR REPLACE FUNCTION public.withdrawal_fail(p_ref text, p_actor uuid, p_reason text, p_reversal boolean DEFAULT false)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v record;
  v_new text;
BEGIN
  IF coalesce(trim(p_reason), '') = '' THEN RAISE EXCEPTION 'A reason is required'; END IF;
  SELECT * INTO v FROM public._withdrawal_lock(p_ref);
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v.status IN ('failed', 'rejected', 'reversed') THEN RETURN 'already_refunded'; END IF;
  IF v.status = 'success' AND NOT p_reversal THEN RETURN 'not_refundable'; END IF;
  IF v.status NOT IN ('pending', 'processing', 'success') THEN RETURN 'not_refundable'; END IF;

  v_new := CASE WHEN v.status = 'success' THEN 'reversed' ELSE 'failed' END;
  PERFORM set_config('wallet.ref', p_ref, true);
  UPDATE public.transactions SET status = v_new::public.transaction_status WHERE id = v.tx_id;
  UPDATE public.user_wallet SET balance = coalesce(balance, 0) + v.amount WHERE user_wallet.user_id = v.user_id;
  IF NOT FOUND THEN
    INSERT INTO public.user_wallet (user_id, balance) VALUES (v.user_id, v.amount);
  END IF;
  PERFORM set_config('wallet.ref', '', true);
  UPDATE public.withdrawal_payouts
  SET last_error = p_reason, queue_reason = NULL, settled_at = now(), updated_at = now()
  WHERE ref = p_ref;
  INSERT INTO public.withdrawal_actions (ref, actor_id, action, note)
  VALUES (p_ref, p_actor, CASE WHEN v_new = 'reversed' THEN 'reversed_refunded' ELSE 'failed_refunded' END, p_reason);
  RETURN 'refunded';
END;
$$;

REVOKE ALL ON FUNCTION
  public.log_wallet_balance_change(),
  public._withdrawal_lock(text),
  public.withdrawal_claim(text, uuid, text),
  public.withdrawal_unclaim(text, uuid, text),
  public.withdrawal_complete(text, uuid, text, text, text),
  public.withdrawal_fail(text, uuid, text, boolean)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.withdrawal_claim(text, uuid, text),
  public.withdrawal_unclaim(text, uuid, text),
  public.withdrawal_complete(text, uuid, text, text, text),
  public.withdrawal_fail(text, uuid, text, boolean)
TO service_role;
