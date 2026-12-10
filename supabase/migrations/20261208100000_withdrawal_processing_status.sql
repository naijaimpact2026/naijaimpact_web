-- Withdrawals sent to Paystack wait in 'processing' until the transfer settles.
-- Kept on its own: a new enum value can't be used in the transaction that adds it.
ALTER TYPE public.transaction_status ADD VALUE IF NOT EXISTS 'processing';
