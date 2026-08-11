-- Leads flagged as duplicate before duplicate_reason existed (V263) never got a reason
-- recorded. Backfill by re-deriving it from the same mobile/email match the app already
-- uses to detect duplicates (mobile checked first, email as fallback).
UPDATE leads d
SET duplicate_reason = CASE
    WHEN d.mobile_normalized IS NOT NULL AND d.mobile_normalized = o.mobile_normalized
        THEN 'Mobile number matches an existing lead'
    WHEN d.email_normalized IS NOT NULL AND d.email_normalized = o.email_normalized
        THEN 'Email matches an existing lead'
    ELSE 'Matches an existing lead'
END
FROM leads o
WHERE d.duplicate_of_lead_id = o.id
  AND d.is_duplicate = true
  AND d.duplicate_reason IS NULL;

-- Duplicates whose original lead no longer exists (deleted) still get a generic reason
-- instead of staying blank.
UPDATE leads
SET duplicate_reason = 'Matches an existing lead'
WHERE is_duplicate = true
  AND duplicate_reason IS NULL;
