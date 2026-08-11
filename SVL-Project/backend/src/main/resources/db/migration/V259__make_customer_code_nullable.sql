-- Make customer_code nullable in case of legacy constraints on customers table
-- Guard: only alter if the column actually exists (it may not on all deployments)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'customers' AND column_name = 'customer_code'
    ) THEN
        ALTER TABLE customers ALTER COLUMN customer_code DROP NOT NULL;
    END IF;
END $$;
