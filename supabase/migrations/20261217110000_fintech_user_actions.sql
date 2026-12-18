-- ============================================================================
-- Fintech and CAC actions that move money or set server-owned columns
-- (2026-12-17)
--
-- The web actions for these wrote balances and statuses from the user's own
-- session: a read-then-write on the retired `wallet` table, and inserts into
-- columns the user may not write (20261016120000 limits them to descriptive
-- columns). Every one of them failed. Each step below is now one SECURITY
-- DEFINER function: it checks the caller, locks what it changes, debits the
-- wallet through web_wallet_debit (balance check + ledger row) and writes the
-- rest in the same transaction, so a failure changes nothing.
--
--   submit_cac_application   wallet-paid CAC registration fee + application
--   repay_loan               NaijaCredit repayment from the wallet
--   ajo_create_group         group with an invite code + creator as member 1
--   ajo_join_group           join by invite code (locks the group: no overfill)
--   safe_create_locked_savings  plan + first deposit together
--
-- Status changes after submission (CAC review, loan approval, Ajo payouts)
-- are staff actions in the admin console.
-- Requires 20261217100000_fintech_ledger_types.sql.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. CAC business-name registration
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_cac_application(
  p_business_id uuid,
  p_proposed_name_1 text,
  p_proposed_name_2 text,
  p_business_nature text,
  p_proprietor_full_name text,
  p_proprietor_nin text,
  p_proprietor_phone text,
  p_business_address text,
  p_business_city text,
  p_business_state text
)
RETURNS public.cac_applications
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid      uuid := auth.uid();
  v_fee      constant numeric := 5000;
  v_nin      text := regexp_replace(coalesce(p_proprietor_nin, ''), '\D', '', 'g');
  v_name1    text := btrim(coalesce(p_proposed_name_1, ''));
  v_name2    text := btrim(coalesce(p_proposed_name_2, ''));
  v_business uuid;
  v_app      public.cac_applications%ROWTYPE;
  v_has_app  boolean;
  v_ref      text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Please sign in again.'; END IF;
  IF v_name1 = '' OR v_name2 = '' THEN RAISE EXCEPTION 'Both proposed business names are required.'; END IF;
  IF length(v_name1) > 120 OR length(v_name2) > 120 THEN RAISE EXCEPTION 'Business names must be 120 characters or fewer.'; END IF;
  IF length(v_nin) <> 11 THEN RAISE EXCEPTION 'NIN must be exactly 11 digits.'; END IF;
  IF btrim(coalesce(p_business_nature, '')) = '' THEN RAISE EXCEPTION 'Describe what the business does.'; END IF;
  IF btrim(coalesce(p_proprietor_full_name, '')) = '' THEN RAISE EXCEPTION 'The proprietor''s full legal name is required.'; END IF;
  IF btrim(coalesce(p_proprietor_phone, '')) = '' THEN RAISE EXCEPTION 'A phone number is required.'; END IF;
  IF btrim(coalesce(p_business_address, '')) = '' OR btrim(coalesce(p_business_state, '')) = '' THEN
    RAISE EXCEPTION 'The business address and state are required.';
  END IF;

  -- The caller's business: the one given if it is theirs, else their latest, else a new one.
  SELECT id INTO v_business FROM public.businesses WHERE id = p_business_id AND user_id = v_uid;
  IF v_business IS NULL THEN
    SELECT id INTO v_business FROM public.businesses WHERE user_id = v_uid ORDER BY created_at DESC LIMIT 1;
  END IF;
  IF v_business IS NULL THEN
    INSERT INTO public.businesses (user_id, name, description, location_state, location_city, step_progress)
    VALUES (v_uid, v_name1, left(btrim(p_business_nature), 1000), btrim(p_business_state),
            nullif(btrim(coalesce(p_business_city, '')), ''), 2)
    RETURNING id INTO v_business;
  END IF;

  -- One submission at a time per business.
  PERFORM 1 FROM public.businesses WHERE id = v_business FOR UPDATE;
  SELECT * INTO v_app FROM public.cac_applications
  WHERE business_id = v_business ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  v_has_app := FOUND;

  IF v_has_app AND v_app.status NOT IN ('draft', 'rejected') THEN
    RAISE EXCEPTION 'This business already has a registration in progress.';
  END IF;

  -- A draft whose fee was already taken isn't charged again. A rejected
  -- application is charged again (staff refund a rejected fee separately).
  IF v_has_app AND v_app.status = 'draft' AND v_app.fee_paid AND v_app.payment_reference IS NOT NULL THEN
    v_ref := v_app.payment_reference;
  ELSE
    v_ref := 'CAC-' || replace(gen_random_uuid()::text, '-', '');
    PERFORM public.web_wallet_debit(v_uid, v_fee::double precision, 'cac_registration', v_ref);
  END IF;

  IF v_has_app THEN
    UPDATE public.cac_applications SET
      proposed_name_1 = v_name1,
      proposed_name_2 = v_name2,
      business_nature = left(btrim(p_business_nature), 1000),
      proprietor_full_name = btrim(p_proprietor_full_name),
      proprietor_nin = v_nin,
      proprietor_phone = btrim(p_proprietor_phone),
      business_address = btrim(p_business_address),
      business_city = coalesce(nullif(btrim(coalesce(p_business_city, '')), ''), 'Lagos'),
      business_state = btrim(p_business_state),
      fee_amount = v_fee,
      fee_paid = true,
      payment_method = 'wallet',
      payment_reference = v_ref,
      status = 'submitted',
      rejection_reason = NULL,
      submitted_at = now(),
      updated_at = now()
    WHERE id = v_app.id
    RETURNING * INTO v_app;
  ELSE
    INSERT INTO public.cac_applications (
      business_id, user_id, proposed_name_1, proposed_name_2, business_nature, proprietor_full_name,
      proprietor_nin, proprietor_phone, business_address, business_city, business_state,
      fee_amount, fee_paid, payment_method, payment_reference, status, submitted_at)
    VALUES (
      v_business, v_uid, v_name1, v_name2, left(btrim(p_business_nature), 1000), btrim(p_proprietor_full_name),
      v_nin, btrim(p_proprietor_phone), btrim(p_business_address),
      coalesce(nullif(btrim(coalesce(p_business_city, '')), ''), 'Lagos'), btrim(p_business_state),
      v_fee, true, 'wallet', v_ref, 'submitted', now())
    RETURNING * INTO v_app;
  END IF;

  -- Submitting unlocks the next Launchpad step; the business becomes
  -- 'registered' only when staff approve it with the CAC number.
  UPDATE public.businesses SET step_progress = greatest(coalesce(step_progress, 1), 3), updated_at = now()
  WHERE id = v_business;

  RETURN v_app;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. NaijaCredit repayment
-- ---------------------------------------------------------------------------
-- outstanding_balance is the amount owed. Repayment rows (one per due date)
-- are marked paid in due order once the total repaid covers them.
CREATE OR REPLACE FUNCTION public.repay_loan(p_loan_id uuid, p_amount numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_loan    public.fintech_credit_loans%ROWTYPE;
  v_amount  numeric(14,2) := round(p_amount, 2);
  v_left    numeric(14,2);
  v_repaid  numeric(14,2);
  v_ref     text;
  v_balance double precision;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Please sign in again.'; END IF;
  IF v_amount IS NULL OR v_amount <= 0 THEN RAISE EXCEPTION 'Enter an amount greater than 0.'; END IF;

  SELECT * INTO v_loan FROM public.fintech_credit_loans WHERE id = p_loan_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Loan not found.'; END IF;
  IF v_loan.status NOT IN ('approved', 'disbursed', 'defaulted') OR coalesce(v_loan.outstanding_balance, 0) <= 0 THEN
    RAISE EXCEPTION 'This loan has nothing left to repay.';
  END IF;
  IF v_amount > v_loan.outstanding_balance THEN
    RAISE EXCEPTION 'That is more than the ₦% you owe.', v_loan.outstanding_balance;
  END IF;

  v_ref := 'LOANPAY-' || replace(gen_random_uuid()::text, '-', '');
  v_balance := public.web_wallet_debit(v_uid, v_amount::double precision, 'loan_repayment', v_ref);

  v_left := v_loan.outstanding_balance - v_amount;
  UPDATE public.fintech_credit_loans
  SET outstanding_balance = v_left,
      status = CASE WHEN v_left <= 0 THEN 'completed'::public.fintech_loan_status ELSE status END,
      updated_at = now()
  WHERE id = p_loan_id;

  v_repaid := v_loan.total_repayable - v_left;
  UPDATE public.fintech_credit_repayments r
  SET status = 'paid', paid_at = now(), updated_at = now()
  FROM (
    SELECT id, sum(amount) OVER (ORDER BY due_at, id) AS running
    FROM public.fintech_credit_repayments
    WHERE loan_id = p_loan_id AND status <> 'waived'
  ) c
  WHERE r.id = c.id
    AND r.status IN ('pending', 'overdue', 'failed')
    AND (v_left <= 0 OR c.running <= v_repaid);

  RETURN jsonb_build_object(
    'reference', v_ref, 'amount', v_amount, 'outstanding', v_left,
    'completed', v_left <= 0, 'wallet_balance', v_balance);
END;
$$;

-- ---------------------------------------------------------------------------
-- 3. NaijaAjo: create and join
-- ---------------------------------------------------------------------------
-- Users may not write invite_token, payout_position or is_active, so these
-- run here. When the last seat is taken, ajo_maybe_start_group (trigger on
-- fintech_ajo_group_members) generates the contribution and payout schedule.
CREATE OR REPLACE FUNCTION public.ajo_create_group(
  p_name text,
  p_description text,
  p_contribution_amount numeric,
  p_payout_frequency public.fintech_payout_frequency,
  p_max_members integer,
  p_rotation_is_transparent boolean DEFAULT true
)
RETURNS public.fintech_ajo_groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_name  text := btrim(coalesce(p_name, ''));
  v_group public.fintech_ajo_groups%ROWTYPE;
  v_token text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Please sign in again.'; END IF;
  IF v_name = '' OR length(v_name) > 100 THEN RAISE EXCEPTION 'Give the group a name (up to 100 characters).'; END IF;
  IF length(coalesce(p_description, '')) > 500 THEN RAISE EXCEPTION 'The description must be 500 characters or fewer.'; END IF;
  IF p_contribution_amount IS NULL OR p_contribution_amount < 100 OR p_contribution_amount > 10000000 THEN
    RAISE EXCEPTION 'The contribution must be between ₦100 and ₦10,000,000.';
  END IF;
  IF p_payout_frequency IS NULL THEN RAISE EXCEPTION 'Choose how often the group pays out.'; END IF;
  IF p_max_members IS NULL OR p_max_members < 2 OR p_max_members > 20 THEN
    RAISE EXCEPTION 'A group has between 2 and 20 members.';
  END IF;

  -- Short code members type in; retry on the rare clash.
  FOR i IN 1..5 LOOP
    v_token := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.fintech_ajo_groups WHERE invite_token = v_token);
  END LOOP;

  INSERT INTO public.fintech_ajo_groups
    (name, description, creator_id, contribution_amount, payout_frequency, max_members,
     rotation_is_transparent, invite_token)
  VALUES
    (v_name, nullif(btrim(coalesce(p_description, '')), ''), v_uid, round(p_contribution_amount, 2),
     p_payout_frequency, p_max_members, coalesce(p_rotation_is_transparent, true), v_token)
  RETURNING * INTO v_group;

  INSERT INTO public.fintech_ajo_group_members (group_id, user_id, payout_position, is_active, accepted_terms)
  VALUES (v_group.id, v_uid, 1, true, true);

  RETURN v_group;
END;
$$;

CREATE OR REPLACE FUNCTION public.ajo_join_group(p_invite_token text)
RETURNS public.fintech_ajo_groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_group public.fintech_ajo_groups%ROWTYPE;
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Please sign in again.'; END IF;

  SELECT * INTO v_group FROM public.fintech_ajo_groups
  WHERE invite_token = upper(btrim(coalesce(p_invite_token, '')))
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'No group has that invite code.'; END IF;
  IF v_group.status <> 'active' THEN RAISE EXCEPTION 'This group is not taking new members.'; END IF;
  IF EXISTS (SELECT 1 FROM public.fintech_ajo_group_members WHERE group_id = v_group.id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'You are already in this group.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.fintech_ajo_contributions WHERE group_id = v_group.id) THEN
    RAISE EXCEPTION 'This group has already started.';
  END IF;

  SELECT count(*)::int INTO v_count FROM public.fintech_ajo_group_members WHERE group_id = v_group.id;
  IF v_count >= v_group.max_members THEN RAISE EXCEPTION 'This group is full.'; END IF;

  INSERT INTO public.fintech_ajo_group_members (group_id, user_id, payout_position, is_active, accepted_terms)
  VALUES (v_group.id, v_uid, v_count + 1, true, true);

  RETURN v_group;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. NaijaSafe: locked plan with its first deposit
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.safe_create_locked_savings(p_title text, p_amount numeric, p_matures_at timestamptz)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid   uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_id    uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Please sign in again.'; END IF;
  IF v_title = '' OR length(v_title) > 100 THEN RAISE EXCEPTION 'Give the plan a name (up to 100 characters).'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Enter an amount greater than 0.'; END IF;
  IF p_matures_at IS NULL OR p_matures_at < now() + interval '1 day' THEN
    RAISE EXCEPTION 'The unlock date must be at least a day away.';
  END IF;
  IF p_matures_at > now() + interval '5 years' THEN RAISE EXCEPTION 'The unlock date must be within 5 years.'; END IF;

  INSERT INTO public.fintech_safe_locked_savings (user_id, title, target_amount, matures_at)
  VALUES (v_uid, v_title, round(p_amount, 2), p_matures_at)
  RETURNING id INTO v_id;

  -- Debits the wallet and credits the plan (raises 'Insufficient balance').
  PERFORM public.contribute_to_locked_savings(v_id, round(p_amount, 2));
  RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. Access: signed-in users and the server only
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION
  public.submit_cac_application(uuid, text, text, text, text, text, text, text, text, text),
  public.repay_loan(uuid, numeric),
  public.ajo_create_group(text, text, numeric, public.fintech_payout_frequency, integer, boolean),
  public.ajo_join_group(text),
  public.safe_create_locked_savings(text, numeric, timestamptz)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.submit_cac_application(uuid, text, text, text, text, text, text, text, text, text),
  public.repay_loan(uuid, numeric),
  public.ajo_create_group(text, text, numeric, public.fintech_payout_frequency, integer, boolean),
  public.ajo_join_group(text),
  public.safe_create_locked_savings(text, numeric, timestamptz)
TO authenticated, service_role;
