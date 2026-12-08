-- ============================================================================
-- Wallet audit, Phase 0 of docs/wallet-recovery-plan.md. READ ONLY.
--
-- Run the whole file once in the Supabase SQL editor (production project).
-- It returns one table (section, item, detail). Export it with "Download CSV"
-- and share the file.
--
-- What it does to the database: nothing. It creates one TEMPORARY function
-- (pg_temp.*), which exists only for this session and disappears when the
-- editor's connection closes. Every query inside is a SELECT. It never reads
-- emails, PINs or bank account numbers.
--
-- Missing tables and columns are reported, not errors, so it runs on any
-- state of the schema (before or after the pending migrations).
-- ============================================================================

CREATE OR REPLACE FUNCTION pg_temp.wallet_audit()
RETURNS TABLE (section text, item text, detail text)
LANGUAGE plpgsql
AS $fn$
#variable_conflict use_column
DECLARE
  has_users     boolean := to_regclass('public.users') IS NOT NULL;
  has_wallet    boolean := to_regclass('public.user_wallet') IS NOT NULL;
  has_tx        boolean := to_regclass('public.transactions') IS NOT NULL;
  has_balance   boolean;
  has_total     boolean;
  has_auth_id   boolean;
  has_bank_name boolean;
  bal           text;
  tot           text;
  -- Sign of each transaction type for the wallet balance:
  --   1 = credit, -1 = debit, 0 = ambiguous (paid by card OR from the wallet,
  --   depending on the flow), absent = unmapped (reported in section 6).
  sign_map      text := $m$
    (VALUES
      ('deposit', 1), ('topup', 1), ('receive', 1), ('transfer_credit', 1),
      ('escrow_release', 1), ('escrow_refund', 1), ('course_sale', 1),
      ('campaign_payout', 1), ('save_withdrawal', 1), ('ajo_payout', 1),
      ('loan_disbursement', 1), ('savings_withdrawal', 1),
      ('withdrawal', -1), ('transfer', -1), ('transfer_debit', -1), ('gift', -1),
      ('escrow_hold', -1), ('course_purchase', -1), ('campaign_donation', -1),
      ('ajo_contribution', -1), ('cooperative_due', -1), ('save_deposit', -1),
      ('savings_topup', -1), ('loan_repayment', -1), ('insurance_premium', -1),
      ('marketplace_purchase', 0)
    ) AS sg(tx_type, s)
  $m$;
BEGIN
  SELECT
    bool_or(column_name = 'balance'),
    bool_or(column_name = 'total')
  INTO has_balance, has_total
  FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'user_wallet';
  has_balance := coalesce(has_balance, false);
  has_total   := coalesce(has_total, false);

  SELECT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'auth_id')
  INTO has_auth_id;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'transactions' AND column_name = 'bank_name')
  INTO has_bank_name;

  bal := CASE WHEN has_balance THEN 'coalesce(w.balance, 0)::numeric' ELSE '0::numeric' END;
  tot := CASE WHEN has_total   THEN 'coalesce(w.total, 0)::numeric'   ELSE '0::numeric' END;

  -- ── 0. Migrations ─────────────────────────────────────────────────────────
  IF to_regclass('supabase_migrations.schema_migrations') IS NOT NULL THEN
    RETURN QUERY EXECUTE $q$
      SELECT '0 migrations'::text, v,
             CASE WHEN EXISTS (SELECT 1 FROM supabase_migrations.schema_migrations m WHERE m.version = v)
                  THEN 'recorded as applied'
                  ELSE 'NOT recorded (may still have been run by hand; see section 1)' END
      FROM unnest(ARRAY[
        '20261017090000', '20261017091000', '20261019100000', '20261019115000',
        '20261019120000', '20261108100000', '20261108110000', '20261108120000',
        '20261112130000']) AS v
    $q$;
    RETURN QUERY EXECUTE $q$
      SELECT '0 migrations'::text, 'latest recorded',
             string_agg(version, ', ' ORDER BY version DESC)
      FROM (SELECT version FROM supabase_migrations.schema_migrations ORDER BY version DESC LIMIT 15) x
    $q$;
  ELSE
    RETURN QUERY SELECT '0 migrations'::text, 'schema_migrations'::text, 'table not found'::text;
  END IF;

  -- ── 1. Schema ─────────────────────────────────────────────────────────────
  RETURN QUERY
  SELECT '1 schema'::text, 'table ' || t,
         CASE WHEN to_regclass('public.' || t) IS NULL THEN 'MISSING' ELSE 'exists' END
  FROM unnest(ARRAY['users', 'user_wallet', 'transactions', 'payment_intents', 'paystack_events',
                    'cron_runs', 'artisan_jobs', 'escrow_holds', 'job_disputes', 'artisan_job_events',
                    'nm_orders', 'nm_escrow', 'funding_payouts']) AS t;

  RETURN QUERY
  SELECT '1 schema'::text, 'columns ' || c.table_name::text,
         string_agg(c.column_name || ':' || c.data_type, ', ' ORDER BY c.ordinal_position)::text
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name IN ('user_wallet', 'transactions', 'payment_intents', 'nm_escrow', 'escrow_holds')
  GROUP BY c.table_name;

  RETURN QUERY
  SELECT '1 schema'::text, 'constraint ' || cl.relname || '.' || co.conname, pg_get_constraintdef(co.oid)
  FROM pg_constraint co
  JOIN pg_class cl ON cl.oid = co.conrelid
  JOIN pg_namespace n ON n.oid = cl.relnamespace
  WHERE n.nspname = 'public' AND cl.relname IN ('user_wallet', 'transactions') AND co.contype IN ('c', 'u', 'p', 'f')
  ORDER BY 2;

  RETURN QUERY
  SELECT '1 schema'::text, 'index ' || i.indexname::text, i.indexdef::text
  FROM pg_indexes i
  WHERE i.schemaname = 'public' AND i.tablename IN ('user_wallet', 'transactions')
  ORDER BY 2;

  RETURN QUERY
  SELECT '1 schema'::text, 'enum ' || t.typname::text, string_agg(e.enumlabel, ', ' ORDER BY e.enumsortorder)::text
  FROM pg_type t
  JOIN pg_enum e ON e.enumtypid = t.oid
  JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public'
    AND t.typname IN ('transaction_type', 'transaction_status', 'notification_type', 'reference_type', 'notification_category')
  GROUP BY t.typname;

  RETURN QUERY
  SELECT '1 schema'::text, 'trigger ' || c.relname || '.' || tg.tgname,
         p.proname || CASE WHEN tg.tgenabled = 'D' THEN ' (DISABLED)' ELSE '' END
  FROM pg_trigger tg
  JOIN pg_class c ON c.oid = tg.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_proc p ON p.oid = tg.tgfoid
  WHERE n.nspname = 'public' AND NOT tg.tgisinternal
    AND c.relname IN ('user_wallet', 'transactions', 'users', 'payment_intents', 'nm_orders', 'nm_escrow', 'notifications')
  ORDER BY 2;

  -- ── 2. Functions that move money ──────────────────────────────────────────
  -- md5/len let us compare the live bodies with the copies in the repo
  -- migrations without printing them. "uses total" is the same test the
  -- single-balance migration uses to refuse to finish.
  RETURN QUERY
  SELECT '2 functions'::text,
         p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
         concat_ws(' | ',
           'md5=' || md5(p.prosrc),
           'len=' || length(p.prosrc),
           CASE WHEN p.prosrc ~* 'user_wallet' THEN 'touches user_wallet' END,
           CASE WHEN p.prosrc ~* 'user_wallet' AND p.prosrc ~* '\mtotal\M' THEN 'USES total' END,
           CASE WHEN p.prosrc ~* '\mtransactions\M' THEN 'touches transactions' END,
           CASE WHEN p.prosecdef THEN 'security definer' END)
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prokind = 'f'
    AND (p.prosrc ~* 'user_wallet|\mtransactions\M|nm_escrow|escrow_holds'
         OR p.proname ~ '^(web_wallet|wallet_|escrow_|nm_)')
  ORDER BY 2;

  -- ── 3. Money snapshot ─────────────────────────────────────────────────────
  IF has_wallet THEN
    RETURN QUERY EXECUTE format($q$
      SELECT '3 money'::text, 'wallets'::text, json_build_object(
        'wallets', count(*),
        'sum_balance', round(sum(%1$s), 2),
        'sum_total', round(sum(%2$s), 2),
        'sum_balance_plus_total', round(sum(%1$s + %2$s), 2),
        'negative_balance_count', count(*) FILTER (WHERE %1$s < 0),
        'negative_balance_sum', round(coalesce(sum(%1$s) FILTER (WHERE %1$s < 0), 0), 2),
        'negative_total_count', count(*) FILTER (WHERE %2$s < 0),
        'total_nonzero_count', count(*) FILTER (WHERE %2$s <> 0),
        'balance_has_fraction_below_kobo', count(*) FILTER (WHERE %1$s <> round(%1$s, 2))
      )::text
      FROM public.user_wallet w
    $q$, bal, tot);

    RETURN QUERY EXECUTE format($q$
      SELECT '3 money'::text, 'NEGATIVE wallet ' || w.user_id::text,
             json_build_object('balance', %1$s, 'total', %2$s)::text
      FROM public.user_wallet w
      WHERE %1$s < 0 OR %2$s < 0
      ORDER BY %1$s + %2$s
      LIMIT 100
    $q$, bal, tot);
  ELSE
    RETURN QUERY SELECT '3 money'::text, 'user_wallet'::text, 'table not found'::text;
  END IF;

  IF has_tx THEN
    RETURN QUERY EXECUTE $q$
      SELECT '3 money'::text, 'ledger ' || t.type::text || ' / ' || t.status::text,
             json_build_object('rows', count(*), 'sum', round(sum(t.amount)::numeric, 2),
                               'oldest', min(t.created_at)::date, 'newest', max(t.created_at)::date)::text
      FROM public.transactions t
      GROUP BY t.type, t.status
      ORDER BY t.type::text, t.status::text
    $q$;

    RETURN QUERY EXECUTE $q$
      SELECT '3 money'::text, 'pending withdrawals by age'::text, json_build_object(
        'under_1_day',  count(*) FILTER (WHERE t.created_at > now() - interval '1 day'),
        '1_to_7_days',  count(*) FILTER (WHERE t.created_at <= now() - interval '1 day' AND t.created_at > now() - interval '7 days'),
        'over_7_days',  count(*) FILTER (WHERE t.created_at <= now() - interval '7 days'),
        'count', count(*),
        'sum', round(coalesce(sum(t.amount), 0)::numeric, 2)
      )::text
      FROM public.transactions t
      WHERE t.type::text = 'withdrawal' AND t.status::text = 'pending'
    $q$;

    RETURN QUERY EXECUTE format($q$
      SELECT '3 money'::text, 'pending withdrawal ' || coalesce(t.ref, t.id::text),
             json_build_object('user_id', t.user_id, 'amount', t.amount, 'created', t.created_at::date,
                               'age_days', (now()::date - t.created_at::date)%s)::text
      FROM public.transactions t
      WHERE t.type::text = 'withdrawal' AND t.status::text = 'pending'
      ORDER BY t.created_at
      LIMIT 100
    $q$, CASE WHEN has_bank_name THEN ', ''bank'', t.bank_name' ELSE '' END);
  END IF;

  IF to_regclass('public.payment_intents') IS NOT NULL THEN
    RETURN QUERY EXECUTE $q$
      SELECT '3 money'::text, 'payment_intents ' || pi.purpose || ' / ' || pi.status,
             json_build_object('count', count(*), 'sum_naira', round(sum(pi.amount_kobo) / 100.0, 2),
                               'oldest', min(pi.created_at)::date)::text
      FROM public.payment_intents pi
      GROUP BY pi.purpose, pi.status
      ORDER BY 2
    $q$;
    RETURN QUERY EXECUTE $q$
      SELECT '3 money'::text, 'NEEDS REVIEW ' || pi.reference,
             json_build_object('user_id', pi.user_id, 'purpose', pi.purpose, 'naira', round(pi.amount_kobo / 100.0, 2),
                               'reason', pi.failure_reason, 'created', pi.created_at::date)::text
      FROM public.payment_intents pi
      WHERE pi.status = 'needs_review'
      ORDER BY pi.created_at
      LIMIT 50
    $q$;
  END IF;

  IF to_regclass('public.paystack_events') IS NOT NULL THEN
    RETURN QUERY EXECUTE $q$
      SELECT '3 money'::text, 'paystack_events ' || e.event,
             json_build_object('count', count(*), 'with_error', count(*) FILTER (WHERE e.error IS NOT NULL),
                               'unprocessed', count(*) FILTER (WHERE e.processed_at IS NULL),
                               'newest', max(e.received_at))::text
      FROM public.paystack_events e
      GROUP BY e.event
      ORDER BY 2
    $q$;
  END IF;

  IF to_regclass('public.cron_runs') IS NOT NULL THEN
    RETURN QUERY EXECUTE $q$
      SELECT '3 money'::text, 'cron ' || r.job || ' ' || to_char(r.started_at, 'YYYY-MM-DD HH24:MI'),
             json_build_object('ok', r.ok, 'finished', r.finished_at IS NOT NULL, 'summary', r.summary)::text
      FROM (SELECT * FROM public.cron_runs ORDER BY started_at DESC LIMIT 10) r
      ORDER BY r.started_at DESC
    $q$;
  END IF;

  -- ── 4. Identity: which id are wallets and ledger rows keyed by? ───────────
  -- The web uses users.id. Older app flows used the auth id, which differs
  -- for some accounts. A wallet under the auth id is invisible to the web.
  IF has_wallet AND has_users AND has_auth_id THEN
    RETURN QUERY EXECUTE format($q$
      SELECT '4 identity'::text, 'wallet keys'::text, json_build_object(
        'by_users_id', count(*) FILTER (WHERE u1.id IS NOT NULL),
        'by_auth_id_only', count(*) FILTER (WHERE u1.id IS NULL AND u2.id IS NOT NULL),
        'by_auth_id_only_money', round(coalesce(sum(%1$s + %2$s) FILTER (WHERE u1.id IS NULL AND u2.id IS NOT NULL), 0), 2),
        'orphan', count(*) FILTER (WHERE u1.id IS NULL AND u2.id IS NULL),
        'orphan_money', round(coalesce(sum(%1$s + %2$s) FILTER (WHERE u1.id IS NULL AND u2.id IS NULL), 0), 2)
      )::text
      FROM public.user_wallet w
      LEFT JOIN public.users u1 ON u1.id = w.user_id
      LEFT JOIN public.users u2 ON u2.auth_id = w.user_id
    $q$, bal, tot);

    RETURN QUERY EXECUTE format($q$
      SELECT '4 identity'::text, 'TWO wallets for user ' || u.id::text,
             json_build_object('by_users_id', %1$s + %2$s, 'by_auth_id',
               (SELECT %3$s + %4$s FROM public.user_wallet w2 WHERE w2.user_id = u.auth_id))::text
      FROM public.users u
      JOIN public.user_wallet w ON w.user_id = u.id
      WHERE u.auth_id IS NOT NULL AND u.auth_id <> u.id
        AND EXISTS (SELECT 1 FROM public.user_wallet w2 WHERE w2.user_id = u.auth_id)
      LIMIT 100
    $q$, bal, tot, replace(bal, 'w.', 'w2.'), replace(tot, 'w.', 'w2.'));

    RETURN QUERY EXECUTE format($q$
      SELECT '4 identity'::text, 'WALLET under auth id ' || w.user_id::text,
             json_build_object('users_id', u2.id, 'money', %1$s + %2$s)::text
      FROM public.user_wallet w
      LEFT JOIN public.users u1 ON u1.id = w.user_id
      JOIN public.users u2 ON u2.auth_id = w.user_id
      WHERE u1.id IS NULL AND %1$s + %2$s <> 0
      LIMIT 100
    $q$, bal, tot);
  END IF;

  IF has_tx AND has_users AND has_auth_id THEN
    RETURN QUERY EXECUTE $q$
      SELECT '4 identity'::text, 'ledger keys'::text, json_build_object(
        'by_users_id', count(*) FILTER (WHERE u1.id IS NOT NULL),
        'by_auth_id_only', count(*) FILTER (WHERE u1.id IS NULL AND u2.id IS NOT NULL),
        'orphan', count(*) FILTER (WHERE u1.id IS NULL AND u2.id IS NULL)
      )::text
      FROM public.transactions t
      LEFT JOIN public.users u1 ON u1.id = t.user_id
      LEFT JOIN public.users u2 ON u2.auth_id = t.user_id
    $q$;
  END IF;

  -- ── 5. Drift: balance vs the ledger ───────────────────────────────────────
  -- ledger_net = successful credits − (successful + pending/processing) debits.
  -- Compared with balance + total, the money a user holds before the
  -- single-balance migration. A drift of exactly 100 is usually the welcome
  -- bonus, which never wrote a ledger row. "ambiguous" is marketplace_purchase:
  -- card-paid orders also write that row without touching the wallet.
  IF has_wallet AND has_tx THEN
    RETURN QUERY EXECUTE format($q$
      WITH sign AS (SELECT * FROM %3$s),
      led AS (
        SELECT t.user_id,
          sum(CASE WHEN sg.s = 1  AND t.status::text = 'success' THEN t.amount
                   WHEN sg.s = -1 AND t.status::text IN ('success', 'pending', 'processing') THEN -t.amount
                   ELSE 0 END)::numeric AS net,
          sum(CASE WHEN sg.s = 0 AND t.status::text IN ('success', 'pending') THEN t.amount ELSE 0 END)::numeric AS ambiguous
        FROM public.transactions t
        LEFT JOIN sign sg ON sg.tx_type = t.type::text
        GROUP BY t.user_id
      ),
      d AS (
        SELECT coalesce(w.user_id, l.user_id) AS user_id,
               %1$s AS balance, %2$s AS total,
               coalesce(l.net, 0) AS net, coalesce(l.ambiguous, 0) AS ambiguous,
               round(%1$s + %2$s - coalesce(l.net, 0), 2) AS drift
        FROM public.user_wallet w
        FULL JOIN led l ON l.user_id = w.user_id
      )
      SELECT '5 drift'::text, 'summary'::text, json_build_object(
        'users', count(*),
        'matches', count(*) FILTER (WHERE abs(drift) < 0.01),
        'exactly_100', count(*) FILTER (WHERE drift = 100),
        'other_positive', count(*) FILTER (WHERE drift >= 0.01 AND drift <> 100),
        'other_positive_sum', round(coalesce(sum(drift) FILTER (WHERE drift >= 0.01 AND drift <> 100), 0), 2),
        'negative', count(*) FILTER (WHERE drift <= -0.01),
        'negative_sum', round(coalesce(sum(drift) FILTER (WHERE drift <= -0.01), 0), 2),
        'explained_if_ambiguous_is_debit', count(*) FILTER (WHERE abs(drift) >= 0.01 AND abs(drift + ambiguous) < 0.01)
      )::text
      FROM d
    $q$, bal, tot, sign_map);

    RETURN QUERY EXECUTE format($q$
      WITH sign AS (SELECT * FROM %3$s),
      led AS (
        SELECT t.user_id,
          sum(CASE WHEN sg.s = 1  AND t.status::text = 'success' THEN t.amount
                   WHEN sg.s = -1 AND t.status::text IN ('success', 'pending', 'processing') THEN -t.amount
                   ELSE 0 END)::numeric AS net,
          sum(CASE WHEN sg.s = 0 AND t.status::text IN ('success', 'pending') THEN t.amount ELSE 0 END)::numeric AS ambiguous,
          count(*) AS rows
        FROM public.transactions t
        LEFT JOIN sign sg ON sg.tx_type = t.type::text
        GROUP BY t.user_id
      ),
      d AS (
        SELECT coalesce(w.user_id, l.user_id) AS user_id,
               %1$s AS balance, %2$s AS total,
               coalesce(l.net, 0) AS net, coalesce(l.ambiguous, 0) AS ambiguous, coalesce(l.rows, 0) AS rows,
               w.user_id IS NULL AS no_wallet,
               round(%1$s + %2$s - coalesce(l.net, 0), 2) AS drift
        FROM public.user_wallet w
        FULL JOIN led l ON l.user_id = w.user_id
      )
      SELECT '5 drift'::text, 'user ' || d.user_id::text, json_build_object(
        'balance', round(d.balance, 2), 'total', round(d.total, 2), 'ledger_net', round(d.net, 2),
        'drift', d.drift, 'ambiguous', round(d.ambiguous, 2), 'ledger_rows', d.rows, 'no_wallet', d.no_wallet
      )::text
      FROM d
      WHERE abs(d.drift) >= 0.01 AND d.drift <> 100
      ORDER BY abs(d.drift) DESC
      LIMIT 150
    $q$, bal, tot, sign_map);
  END IF;

  -- ── 6. Ledger types the sign map doesn't know ─────────────────────────────
  IF has_tx THEN
    RETURN QUERY EXECUTE format($q$
      WITH sign AS (SELECT * FROM %1$s)
      SELECT '6 unmapped type'::text, t.type::text,
             json_build_object('rows', count(*), 'sum', round(sum(t.amount)::numeric, 2),
                               'statuses', string_agg(DISTINCT t.status::text, ','))::text
      FROM public.transactions t
      LEFT JOIN sign sg ON sg.tx_type = t.type::text
      WHERE sg.tx_type IS NULL
      GROUP BY t.type
    $q$, sign_map);
  END IF;

  -- ── 7. Escrow ─────────────────────────────────────────────────────────────
  IF to_regclass('public.nm_escrow') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_schema = 'public' AND table_name = 'nm_escrow' AND column_name = 'status') THEN
    RETURN QUERY EXECUTE $q$
      SELECT '7 escrow'::text, 'nm_escrow ' || coalesce(e.status::text, 'null'),
             json_build_object('count', count(*), 'oldest', min(e.created_at)::date)::text
      FROM public.nm_escrow e
      GROUP BY e.status
    $q$;
  END IF;

  IF to_regclass('public.nm_orders') IS NOT NULL THEN
    RETURN QUERY EXECUTE $q$
      SELECT '7 escrow'::text, 'nm_orders ' || coalesce(o.status::text, 'null'),
             json_build_object('count', count(*), 'sum', round(sum(o.total_amount)::numeric, 2))::text
      FROM public.nm_orders o
      GROUP BY o.status
    $q$;
  END IF;

  IF to_regclass('public.escrow_holds') IS NOT NULL THEN
    RETURN QUERY EXECUTE $q$
      SELECT '7 escrow'::text, 'escrow_holds ' || h.status,
             json_build_object('count', count(*), 'sum_naira', round(sum(h.amount_kobo) / 100.0, 2))::text
      FROM public.escrow_holds h
      GROUP BY h.status
    $q$;
  END IF;

  RETURN QUERY SELECT '9 done'::text, 'generated'::text, now()::text;
END
$fn$;

SELECT * FROM pg_temp.wallet_audit();
