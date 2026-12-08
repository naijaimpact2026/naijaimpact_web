# Wallet fixing and recovery: implementation plan

Status: draft, 2026-12-08. Nothing in this plan has been applied to the live database.

## Goal

Every naira a user pays in is either in their balance, paid out to their bank, or accounted for by a ledger row someone can explain. When something goes wrong (a missed webhook, a payment of the wrong amount, a failed payout, a refund or chargeback), the system detects it and either fixes it automatically or puts it in front of an admin with the actions needed to resolve it.

## Decided (2026-12-08)

- **Payouts:** both automatic payouts (Paystack Transfers) and admin payouts. Requests that are eligible pay out automatically. Everything else, and anything the automatic path can't finish, goes to an admin queue.
- **Admins:** any account with `role = 'admin'`.
- **No refunded deposits and no negative balances.** The app never refunds a deposit, and a balance can never go below zero, whatever happens. Every failure has a fallback that keeps the money and the records intact (see "Safety rules").
- **Welcome bonus:** keep the ₦100 for now.

## Safety rules

These apply to every phase. A change that breaks one of them doesn't ship.

1. **A balance never goes below zero.**
   - Enforced in the database with `CHECK (balance >= 0)` on `user_wallet`, so even a bug or a hand-written query can't break it.
   - Every debit locks the row (`FOR UPDATE`) and checks funds first.
   - Before the constraint is added, Phase 0 lists any balance that is already negative, so it can be fixed with an audited adjustment.
2. **No deposit refunds from the app.**
   - A payment that doesn't match its intent (wrong amount, order no longer payable) is credited to the payer's wallet as a deposit. It is not refunded.
   - The user can then spend or withdraw it.
3. **A refund or chargeback started outside the app is recovered without going negative.**
   - Paystack can still refund or reverse a charge from its dashboard or the payer's bank. When that happens:
     - **Debit what's available:** debit the user's available balance, up to the refunded amount.
     - **Record any shortfall:** record what couldn't be debited in a new `wallet_recoveries` table (user, reference, amount owed, amount recovered, status).
     - **Freeze the wallet:** while a recovery is open, `user_wallet.frozen_at` blocks withdrawals and transfers out. Deposits and incoming transfers still work.
     - **Repay from new credits:** every later credit first repays the open recovery, inside the same database transaction. It writes a `recovery_debit` ledger row and never takes the balance below zero.
     - **Unfreeze when settled:** when the shortfall reaches zero, the recovery closes and the freeze lifts.
     - **Admin overrides:** an admin can close or write off a recovery from the payments console, with a note.
4. **Nothing is lost when a step fails.**
   - **Raw events stored first:** every Paystack event is stored in `paystack_events` before it's processed, as today. Processing that fails leaves `error` set, and a replay re-runs it.
   - **Every balance change leaves a record:** it goes through a database function that writes a ledger row in the same transaction. A new trigger writes `wallet_balance_log` (user, old balance, new balance, ledger ref, time) on every `user_wallet.balance` change, so a balance can always be traced, even when a change bypasses the usual functions.
   - **Rows are never deleted:** money rows change status (`pending` → `processing` → `success`, `failed` or `reversed`).
   - **A payout can't be paid twice:** the withdrawal reference is sent to Paystack as the transfer reference, and Paystack rejects a duplicate reference. A state change only applies if the row is still in the expected state.
   - **Backups before migrations:** a backup or point-in-time snapshot is taken before every migration that touches money.
   - **Unknown means wait:** when Paystack can't be reached or answers ambiguously, the row stays in its current state and the cron checks it again. Nothing is marked failed or refunded on a guess.

## Phase 0 findings (production audit, 2026-12-08)

Source: `scripts/wallet-audit/wallet-audit.sql`, run on production on 2026-12-08.

**Better than expected:**
- **All migrations are applied.** That includes the payment intents, artisan escrow and single-balance migrations. `total` is retired (`CHECK (total = 0)`), and no database function uses it any more.
- **Live code matches the repo.** All 22 money functions match the copies in the repo exactly. 13 were applied from CRLF copies of the files; the code is identical.
- **No negative balances,** and no amounts with fractions of a kobo. The `balance >= 0` constraint can be added straight away.
- **Ids are consistent.** Every wallet and ledger row is keyed by `users.id`; none are under an auth id or orphaned.
- **The Paystack webhook works.** 3 `charge.success` events, all processed, matching the 3 settled deposits (₦65,000). No payment is in `needs_review`.
- **Escrow is unused.** Product escrow (`nm_escrow`, `nm_orders`) and artisan escrow (`escrow_holds`) are empty.

**Needs action:**

| # | Finding | Action |
|---|---|---|
| F1 | **2 withdrawals have been waiting 25 and 17 days** (₦26,875 and ₦2,000, both to OPay). Nothing pays them. | Pay them by hand now and mark each with `select wallet_complete_withdrawal('<ref>')`. This only flips `pending` → `success` and doesn't touch the balance, because the hold was already taken. Check F3 before paying the ₦26,875. |
| F2 | **The reconcile cron has never recorded a run** (`cron_runs` is empty). It records a run only after the `CRON_SECRET` check, so the secret is probably not set in Vercel production, or the cron isn't deployed. 4 deposit intents (₦102,000, since 2026-11-13) have never been checked against Paystack, and the user-side check only looks back 48 hours. | Set `CRON_SECRET` in Vercel production and redeploy. Then call `/api/cron/reconcile-payments` once by hand with `Authorization: Bearer <secret>`. Most of these are likely abandoned checkouts, but any that were paid will be credited. |
| F3 | **One user has ₦53,750 more than the ledger explains** (`ed6ecce3…`: balance ₦81,875, ledger ₦28,125). This is the amount of the 2026-10-02 withdrawal `WTH-1790941093568-JDZA`, which the single-balance migration marked `failed`. The extra money has no credit row: the web wrote no deposit rows before 2026-10-19. This is the same user as the ₦26,875 withdrawal in F1. | Check the Paystack dashboard for this user's payments before 2026-10-19. If the money is genuine, record it with an `opening_balance` row (2.2). If not, correct it with an audited adjustment before paying out. |
| F4 | **37 users have exactly ₦100 more than the ledger** (the welcome bonus, which writes no ledger row). | `create_wallet_for_new_user` should write a `welcome_bonus` ledger row from now on, and the existing 37 get `opening_balance` rows (2.2). |
| F5 | **`user_wallet.user_id` and `transactions.user_id` reference `auth.users(id)`,** while the app keys them by `users.id`. This works only while the two ids are equal. An account where they differ can't get a wallet (the foreign key fails). | Count such accounts (follow-up query below). New wallet tables reference `public.users(id)`. |
| F6 | **The existing deposit and withdrawal notification triggers** fire only on INSERT, and only for the old types (`topup`, and `withdrawal` with status `success`). Web deposits (`deposit`) and withdrawals marked paid by UPDATE notify nobody. | Phase 6 stands. Add notifications in the new state functions, not in these triggers. |

Follow-up query for F5 (read only):

```sql
select count(*) filter (where u.auth_id is distinct from u.id) as id_differs_from_auth,
       count(*) filter (where w.user_id is null)              as users_without_wallet,
       count(*)                                              as users
from public.users u left join public.user_wallet w on w.user_id = u.id;
```

**Effect on the plan:**
- **Phase 1 is done**, except for the safety constraints, which move to the first migration of the next step.
- **Phase 2 is small:** 38 opening-balance rows (F3 and F4).
- **The withdrawal queue (Phase 3) is the most urgent build.**

## Where things stand

What already works, in code:

| Area | Where | Notes |
|---|---|---|
| Wallet core | `lib/wallet/service.ts` | One balance (`user_wallet.balance`). Used by the web server actions and the mobile REST API (`/api/wallet/*`). |
| Deposits | `startDeposit` → Paystack → `settleSuccessfulCharge` (`lib/payments/settle.ts`) | A server-side `payment_intent` is recorded before checkout. Settlement is idempotent through the unique `(ref, type)` index on `transactions`. |
| Missed-webhook recovery | `/api/cron/reconcile-payments` (daily, 03:30) plus `checkPendingPayments` and the "recover deposit" form in `DepositModal` | Checks pending intents against Paystack. Marks them abandoned after 48h. |
| Transfers | `web_wallet_transfer` RPC | Atomic and PIN-checked. |
| Withdrawals | `web_wallet_debit` with status `pending` | Takes the money off the balance and records a pending row. **Nothing ever pays it out.** |
| Webhook audit | `paystack_events` | Refund, transfer and chargeback events are only logged with a note. |
| Artisan escrow | `escrow_fund_job` / `escrow_release_job` / `escrow_cancel_job`, `/app/admin/disputes` | Release happens only when the customer approves. |

Known gaps:

1. **Migrations not applied to the live database (as of the last check):** `20261108100000` (payment intents), `20261108110000`, `20261108120000` (artisan escrow) and `20261112130000` (single balance). Until the single-balance migration runs, database functions that still use `user_wallet.total` hold money the web can't see.
2. **Withdrawals never get paid.** There is no admin queue and no Paystack Transfers. `WTH-…` rows stay `pending` for ever.
3. **No admin tool for `needs_review` payments.** These are payments where Paystack took the money but the amount or the order didn't match. The cron only logs a count.
4. **Refunds and chargebacks** are only logged. A refunded deposit stays in the wallet and can be spent or withdrawn.
5. **Nothing checks the ledger against balances.** If `balance` drifts from the sum of the ledger, nobody finds out.
6. **Money is stored as `double precision`.** `web_wallet_*` take and store floats.
7. **Product-order escrow** (`nm_create_escrow_order`, `nm_escrow`) exists only in the live database. No code releases `nm_escrow` to sellers, so where seller payouts happen is unknown.
8. **Users aren't notified** of wallet events (deposit credited, withdrawal paid or failed). The `wallet_deposit` and `wallet_withdrawal` notification types already exist.
9. **The daily cron is the only automatic recovery** (Vercel Hobby plan). Anyone who doesn't open the wallet waits up to 24 hours.

## Plan

The phases are listed in dependency order. Phases 0 and 1 block everything else. Phases 2 to 5 can then run in parallel.

### Phase 0: Audit the live database (read only)

We can't fix what we haven't measured. Each step below is a read-only SQL script run in the Supabase SQL editor; nothing writes.

- **0.1 Schema check.** `scripts/wallet-audit/01-schema.sql`. Which of these exist: `payment_intents`, `paystack_events`, `cron_runs`, `artisan_jobs`, `escrow_holds`, the `transactions_ref_type_key` index, the `user_wallet.total` column? Which functions still reference `total` (`pg_proc.prosrc ILIKE '%total%'` on functions that touch `user_wallet`)? Diff the live bodies of the 11 functions rewritten in `20261112130000` against the copies taken from `naija_impact/supabase/migrations`. That migration replaces them, so the copies must match what is live.
- **0.2 Money snapshot.** `02-money.sql`. Totals of `balance` and `total`. Count and sum of pending withdrawals by age. Every non-`success`/`failed` row in `transactions`. `payment_intents` grouped by status, if the table exists. The latest `cron_runs`. **Every wallet with `balance < 0` or `total < 0`**: these must be fixed before the `balance >= 0` constraint can be added.
- **0.3 Ledger drift.** `03-drift.sql`. For each user, `balance` minus the signed sum of their ledger rows (see 2.1 for the sign map). List every user where the difference isn't zero. Expect some differences from the welcome bonus, which never wrote a ledger row, and from older app flows.
- **0.4 Product escrow.** `04-nm-escrow.sql`. The `nm_escrow` status distribution. Bodies of every `nm_*` function that moves money. Answer the question in gap 7.
- **0.5 Paystack dashboard.** Find where the webhook URL points (Settings → API Keys & Webhooks). Check whether the account has Transfers enabled and whether transfer OTP is on.

**Deliverable:** a short findings note. It decides the shape of phases 1 and 2.

### Phase 1: Apply the pending migrations

These require explicit approval for each step.

1. Take a backup first: `pg_dump` of `user_wallet`, `transactions`, `payment_intents` (if present) and `nm_escrow`, or a Supabase point-in-time snapshot.
2. Apply them in order: `20261108100000` → `20261108110000` → `20261108120000` → `20261112130000`. The last one aborts and rolls back by itself if any function still mentions `total`.
3. Re-run 0.2 and 0.3. The totals before and after must match: `sum(balance)` after equals `sum(balance + total)` before.
4. Fix any negative balances found in 0.2 with an audited adjustment (2.4), then add `CHECK (balance >= 0)` and the `wallet_balance_log` trigger (safety rules 1 and 4). Both go in their own migration.
5. Smoke test on production with small amounts: a deposit, a transfer, a withdrawal request, the "recover deposit" form, and one artisan job funded and released.

**Rollback:** each migration runs in a single transaction. If a step fails, nothing from that step is applied. If something is wrong after it's applied, restore from the backup taken in step 1.

### Phase 2: Ledger integrity and adjustments

- **2.1 Signed ledger view** (new migration). Create `wallet_ledger_signed(user_id, amount_signed, type, status, ref, created_at)`, with one explicit sign per `transaction_type`:
  - Credits (+): deposit, topup, transfer_credit, receive, escrow_release, escrow_refund, course_sale, campaign_payout, ajo_payout, savings_withdrawal, loan_disbursement, adjustment_credit, opening_balance, recovery_reversal (a recovery given back after a chargeback we won).
  - Debits (−): withdrawal (pending, processing and success all count), transfer_debit, escrow_hold, marketplace_purchase paid from the wallet, course_purchase, campaign_donation, ajo_contribution, savings_topup, loan_repayment, insurance_premium, adjustment_debit, recovery_debit.
  - `reversed` and `failed` rows count as zero. A refunded hold has already been added back to the balance.

  Every type in the enum must be in the map. A test fails when a new enum value is added without a sign.
- **2.2 Opening balances.** For each user whose drift (0.3) comes from history before the ledger existed, insert one `opening_balance` row dated at the cutover, so the ledger explains today's balance. This is a one-off and needs approval; the list of rows gets reviewed before insert.
- **2.3 `wallet_drift()` function.** Returns the users whose `balance` is not equal to the signed ledger sum. The daily cron calls it and stores the count and the user ids in `cron_runs.summary.drift`.
- **2.4 `wallet_admin_adjust(p_user, p_amount, p_direction, p_reason, p_admin)` RPC.** The only sanctioned way to change a balance by hand. It writes an `adjustment_credit` or `adjustment_debit` row with the reason and the admin's id (new columns `transactions.note` and `transactions.actor_id`, or a `wallet_adjustments` table). A debit can't take the balance below zero. Service role only.

### Phase 3: Withdrawal payouts (automatic and admin)

**Status (2026-12-08): built, not yet deployed. Migrations not applied.**

| Piece | Where |
|---|---|
| `processing` status | `supabase/migrations/20261208100000_withdrawal_processing_status.sql` (apply first, on its own) |
| `balance >= 0` constraint, balance log, payout tables, state functions | `supabase/migrations/20261208110000_wallet_payouts.sql`. Tested on local Postgres 18 with the production schema shape: 28 checks plus a two-session race on the claim. |
| Payout logic (claim, then transfer, then settle; nothing refunded on a guess) | `lib/wallet/payouts.ts` |
| Paystack transfer calls | `lib/payments/paystack.ts` (`paystackInitiateTransfer`, `paystackVerifyTransfer`, `paystackCreateRecipient`, `paystackBalanceKobo`) |
| Automatic payout right after a request | `requestWithdrawal` in `lib/wallet/service.ts`. The web form now sends the bank code, and the server checks the account name itself. |
| Admin queue | `/app/admin/withdrawals` (`app/app/admin/withdrawals/page.tsx`, `components/app/admin/WithdrawalsQueueClient.tsx`, `lib/actions/admin-withdrawals.ts`) |
| Transfer webhook | `app/api/paystack/webhook/route.ts`: `transfer.success`, `transfer.failed` and `transfer.reversed` are confirmed with Paystack before acting. |
| Daily check of transfers still processing | `reconcilePayouts` in `/api/cron/reconcile-payments` |

**Settings** (Vercel env):

| Setting | Default | Meaning |
|---|---|---|
| `AUTO_PAYOUT_ENABLED` | off | `true` turns automatic payouts on. Off means every request waits for an admin. |
| `AUTO_PAYOUT_MAX` | 50000 | Largest withdrawal (₦) paid automatically. |
| `AUTO_PAYOUT_DAILY_MAX` | 100000 | Most (₦) paid automatically to one user in 24 hours. |

**Deploy order:**
1. Apply `20261208100000`, then `20261208110000`.
2. Deploy the code.
3. In Paystack: enable Transfers, turn off transfer OTP, fund the balance.
4. Test one small withdrawal using Paystack **test** keys on staging.
5. Set `AUTO_PAYOUT_ENABLED=true` in production.

**Older requests:** the 2 withdrawals made before this change have no bank code. Use "I paid it myself" for them.

Both paths share one state machine on the withdrawal row (`transactions`, type `withdrawal`):

```
pending ──auto or admin approve──▶ processing ──transfer.success──▶ success
   │                                   │
   │                                   ├─transfer.failed / reversed──▶ failed (hold refunded)
   │                                   └─no answer───────────────────▶ stays processing; cron verifies
   ├─admin "paid outside the app"─▶ success
   └─admin reject──────────────────▶ failed (hold refunded)
```

- **State changes:** each one is a database function that only applies if the row is in the expected state (`UPDATE … WHERE status = 'processing'`). A repeated or late event therefore does nothing.
- **Refunding the hold:** done by the same function, in the same transaction as the status change.
- **New status:** `processing` is added to `transaction_status`.

**Automatic payout:**
- **Eligibility:** right after `requestWithdrawal` takes the hold, the server checks whether the request can pay out automatically. All of these must hold:
  - the amount is at or below `AUTO_PAYOUT_MAX` (an env setting; suggested start ₦50,000);
  - the user's automatic payouts today stay within `AUTO_PAYOUT_DAILY_MAX`;
  - the wallet isn't frozen and has no open recovery;
  - the account is older than 24 hours (keeps the ₦100 bonus from being farmed through new accounts);
  - the account was verified through Paystack's account lookup (resolve);
  - the Paystack balance (`GET /balance`) covers the amount.
- **If eligible:**
  1. Create or reuse a Paystack transfer recipient for the bank account. The recipient code is cached in a new `payout_recipients` table keyed by user, bank and account.
  2. Call `POST /transfer` with `reference = WTH-…`.
  3. Mark the row `processing`.
- **If not eligible, or any of those calls fails:** the row stays `pending` and goes to the admin queue with the reason stored (`payout_note`). The user sees "Processing", which is accurate either way.
- **Kill switch:** `AUTO_PAYOUT_ENABLED=false` sends everything to the admin queue, for example while the Paystack balance is being topped up.

**Webhook and reconcile:**
- **Transfer events:** in `app/api/paystack/webhook/route.ts`, `transfer.success`, `transfer.failed` and `transfer.reversed` stop being log-only. They call the state functions by reference.
- **Daily cron:** verifies every `processing` withdrawal older than 30 minutes with `GET /transfer/verify/:reference` and applies the result.
- **Stuck transfers:** a withdrawal still `processing` after 72 hours is flagged to admins. It is not failed automatically, because the money may have left.

**Admin queue: `/app/admin/withdrawals`** (any `role = 'admin'`; same guard as `/app/admin/disputes`):
- **Tabs:** Pending (needs a decision), Processing (sent to Paystack), Done.
- **Columns:** user, amount, bank, account, account name, age, and the reason it wasn't paid automatically.
- **Actions:**
  - **Approve:** sends it through the same automatic path (Paystack transfer).
  - **Mark paid outside the app:** asks for the bank or transfer reference, then sets the row to `success`.
  - **Reject:** asks for a reason, sets the row to `failed` and refunds the hold. The user is notified with the reason.
- **Audit trail:** every action records the admin's id and the time in a new `withdrawal_actions` log.

**Paystack setup (needed for automatic payouts):** Transfers enabled on the account, transfer OTP turned off (Settings → Preferences), and a Paystack balance kept funded.

**Notes:**
- **Existing functions:** `wallet_complete_withdrawal` and `wallet_fail_withdrawal` stay as they are for older rows. Before relying on them for web `WTH-…` rows, test them on a local Postgres against rows written by `web_wallet_debit`. The new state functions replace them once they pass.
- **Before Phase 1:** a failed withdrawal refunds into `total`, where the web can't see it. Don't run the admin queue's Reject action until Phase 1 is applied.
- **Notifications:** the user is notified on `processing`, `success` and `failed` (`wallet_withdrawal` type).

### Phase 4: Payment recovery console

New page `/app/admin/payments`, admins only.

- **Find a payment:** search by reference, user, or payer email. It shows the intent, the `paystack_events` for it, the ledger rows, and a live `paystackVerify` result.
- **Review queue:** the `needs_review` intents, with the reason (`failure_reason`). Actions:
  - **Credit to wallet (default):** the amount actually paid becomes a deposit through `web_wallet_credit` (idempotent on the reference). There is no refund action (safety rule 2).
  - **Settle orders:** when an order total changed, re-run `settleOrders` after the admin confirms.
  - **Dismiss:** with a note.
- **Webhook replay:** `paystack_events` rows with `error` set and `processed_at` null get a re-run that calls `completeCharge` again. This is safe because settlement is idempotent.
- **Refunds and chargebacks started outside the app:**
  - `refund.processed`, `transfer.reversed` on an already-credited payment, and `charge.dispute.create` all go through `wallet_recover(p_user, p_ref, p_amount)`, following safety rule 3: debit what's available, record the shortfall in `wallet_recoveries`, and freeze withdrawals and transfers out.
  - **Marketplace orders:** cancel the order and its escrow if they're still unfulfilled; otherwise send to review.
  - **Recoveries tab:** lists open recoveries with what's owed and what's been recovered. Actions: close or write off (with a note), and unfreeze.
  - **Chargeback won by us** (`charge.dispute.resolve` in our favour): the recovered amount is credited back and the recovery closes.

### Phase 5: Precision

- **Column types:** move `user_wallet.balance` and `transactions.amount` from `double precision` to `numeric(14,2)`.
- **Function signatures:** recreate the `web_wallet_*` and `escrow_*` functions with `numeric` parameters. Drop the old signatures in the same migration so nothing calls them by mistake.
- **App code:** keep sending naira as numbers; PostgREST passes them through. Round to 2 decimal places in `service.ts` before calling RPCs.
- **Order:** run this after Phase 1 and after 2.1, so drift can be checked before and after the type change.

### Phase 6: Notifications, monitoring, mobile cutover

- **User notifications:**
  - `wallet_deposit` when a deposit settles (from `creditDeposit`).
  - `wallet_withdrawal` when a withdrawal is paid or failed.
  - `transaction_received` for incoming transfers.
- **Admin alerts:** after each cron run, if `needsReview > 0`, drift is non-zero, stale withdrawals exist, or `ok = false`, insert a `system` notification for every admin. Alerting by email can come later.
- **Faster recovery without paid crons:** `checkPendingPayments` already runs when the wallet page opens. Also run it after login and on the Paystack callback, so most missed webhooks recover within minutes.
- **Mobile cutover:**
  - Mobile moves to `/api/wallet/*`.
  - Drop the `wallet` Edge Function and the `wallet_credit_topup`, `wallet_begin_withdrawal` and `wallet_reverse_topup` functions.
  - Remove the old Paystack key and webhook so only one remains.

## Testing

- **SQL:** every new or changed function is tested on a throwaway local Postgres first, as was done for the escrow migrations. The scripts go in `scripts/wallet-audit/tests/`. Each covers credit and debit idempotency, insufficient funds, concurrent debits (two sessions, `FOR UPDATE`), each withdrawal state change (including a repeat or late event, which must do nothing), recovery with and without enough balance (the balance must never go below zero, and later credits repay the shortfall first), the `balance >= 0` constraint rejecting a direct bad update, and drift staying zero after each.
- **Scenarios to run end to end on staging:**
  1. Deposit succeeds, but the webhook is blocked. The deposit is recovered by `checkPendingPayments` and by the cron.
  2. Deposit paid with the wrong amount. It lands in `needs_review`; the admin credits it and the balance is right.
  3. A small withdrawal pays out automatically: `processing`, then `success` on `transfer.success`.
  4. A large withdrawal goes to the admin queue. The admin approves, and it pays out through Paystack.
  5. With the Paystack balance too low or `AUTO_PAYOUT_ENABLED=false`, the withdrawal lands in the admin queue with the reason shown.
  6. `transfer.failed` is received. The hold is refunded once (send the event twice to check) and the user is notified.
  7. An admin rejects a withdrawal. The hold is refunded and the user sees the reason.
  8. A deposit is refunded from the Paystack dashboard after half of it was spent. The balance goes to zero, not below; the rest is recorded as a recovery; the wallet is frozen. The next deposit repays the recovery first, and the wallet unfreezes when it's fully repaid.
  9. Two transfers sent at the same moment that together exceed the balance. One fails.
  10. The same webhook is delivered twice. It is credited once.

## Decisions needed

Payouts, admins, refunds, negative balances and the welcome bonus are decided (see the top of this document). Still open:

1. **Automatic payout limits:** the starting values for `AUTO_PAYOUT_MAX` (suggested ₦50,000 per withdrawal) and `AUTO_PAYOUT_DAILY_MAX` (suggested ₦100,000 per user per day).
2. **KYC:** an identity check before large withdrawals, or are the limits in point 1 enough for now?

## Order of work

| Step | Depends on | Output |
|---|---|---|
| Phase 0 audit | none | findings note |
| Phase 1 migrations | 0, approval | single balance live, intents live |
| Safety constraints (`balance >= 0`, balance log) | 1 | no negative balance possible; every change traceable |
| 3 withdrawal state machine and admin queue | 1 | backlog paid; admins can approve, mark paid or reject |
| 3 automatic payouts | state machine, Paystack Transfers set up | small withdrawals pay out on their own |
| 4 recovery console and `wallet_recover` | 1, safety constraints | mismatched payments credited; refunds and chargebacks recovered without going negative |
| 2 ledger integrity | 0, 1 | daily drift check, audited adjustments |
| 6 notifications and alerts | 3, 4 | users and admins informed |
| 5 precision | 2 | numeric money |
| Mobile cutover | 3 | one wallet system |
