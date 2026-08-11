-- Company UPI IDs / bank accounts offered to customers on the public payment link page.
CREATE TABLE IF NOT EXISTS payment_accounts (
    id BIGSERIAL PRIMARY KEY,
    account_type VARCHAR(20) NOT NULL DEFAULT 'BANK',
    display_name VARCHAR(150),
    upi_id VARCHAR(150),
    account_name VARCHAR(150),
    account_number VARCHAR(50),
    ifsc_code VARCHAR(20),
    bank_name VARCHAR(150),
    branch VARCHAR(150),
    notes VARCHAR(500),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS ix_payment_accounts_active ON payment_accounts (is_active, sort_order);

-- Which account the payer said they used, for reconciliation.
ALTER TABLE payment_links ADD COLUMN IF NOT EXISTS payment_account_id BIGINT;
