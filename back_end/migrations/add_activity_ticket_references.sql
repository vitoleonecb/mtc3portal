-- Apply once AFTER create_activity_events.sql, before this API/worker release.
-- Nullable historical references intentionally have no cascading foreign keys.
ALTER TABLE activity_events
  ADD COLUMN showcase_id BIGINT UNSIGNED NULL,
  ADD COLUMN ticket_id BIGINT UNSIGNED NULL,
  ADD INDEX activity_showcase_time (showcase_id, occurred_at, id),
  ADD INDEX activity_ticket_time (ticket_id, occurred_at, id);
