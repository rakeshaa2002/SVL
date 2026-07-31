-- Make name column nullable in legacy customers table to support new customer fields
-- Guard: only alter if the column actually exists (it may not on all deployments)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'customers' AND column_name = 'name'
    ) THEN
        ALTER TABLE customers ALTER COLUMN name DROP NOT NULL;
    END IF;
END $$;
