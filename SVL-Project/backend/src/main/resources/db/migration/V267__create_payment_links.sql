-- Shareable manual payment links: the payer settles offline (UPI / bank transfer) and uploads a
-- receipt, which is recorded as a PENDING lead_payment_entries row for the accounts team to verify.
CREATE TABLE IF NOT EXISTS payment_links (
    id BIGSERIAL PRIMARY KEY,
    token VARCHAR(64) NOT NULL,
    lead_id BIGINT,
    sales_order_id BIGINT,
    amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    payment_entry_id BIGINT,
    created_by_user_id BIGINT,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP,
    submitted_at TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_payment_links_token ON payment_links (token);
CREATE INDEX IF NOT EXISTS ix_payment_links_sales_order_id ON payment_links (sales_order_id);
