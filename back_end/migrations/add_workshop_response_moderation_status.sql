-- Step 4: distinguish an unreviewed response from an intentional decline.
-- Existing acceptance=0 rows have no review history, so they are backfilled as
-- pending. They remain excluded from public analytics until an admin reviews them.
ALTER TABLE workshop_responses
  ADD COLUMN moderation_status ENUM('pending', 'approved', 'declined')
    NOT NULL DEFAULT 'pending' AFTER workshop_response_acceptance;

UPDATE workshop_responses
SET moderation_status = CASE
  WHEN workshop_response_acceptance = 1 THEN 'approved'
  ELSE 'pending'
END;
