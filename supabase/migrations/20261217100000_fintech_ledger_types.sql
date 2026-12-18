-- Ledger types used by 20261217110000_fintech_user_actions.sql.
-- ADD VALUE can't be used in the transaction that adds it, so this is its own migration.
ALTER TYPE public.transaction_type ADD VALUE IF NOT EXISTS 'cac_registration';  -- CAC business-name registration fee
ALTER TYPE public.transaction_type ADD VALUE IF NOT EXISTS 'loan_repayment';    -- NaijaCredit repayment from the wallet
