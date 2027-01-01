-- Apply before deploying activity recording. MySQL 8 / InnoDB.
-- Historical IDs intentionally have no foreign keys or cascading deletes.
CREATE TABLE IF NOT EXISTS activity_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  occurred_at DATETIME(3) NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  outcome VARCHAR(20) NOT NULL,
  actor_kind VARCHAR(16) NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NULL,
  workshop_id BIGINT UNSIGNED NULL,
  module_id BIGINT UNSIGNED NULL,
  prompt_id BIGINT UNSIGNED NULL,
  response_id BIGINT UNSIGNED NULL,
  request_id CHAR(36) NULL,
  job_id VARCHAR(100) NULL,
  metadata JSON NOT NULL,
  INDEX activity_time (occurred_at, id),
  INDEX activity_user_time (user_id, occurred_at, id),
  INDEX activity_actor_time (actor_user_id, occurred_at, id),
  INDEX activity_workshop_time (workshop_id, occurred_at, id),
  INDEX activity_request (request_id, occurred_at, id),
  INDEX activity_job (job_id, occurred_at, id)
) ENGINE=InnoDB;
