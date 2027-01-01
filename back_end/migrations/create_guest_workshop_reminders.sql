-- Apply before deploying guest 24-hour reminder API/worker code.
-- One optional reminder per guest/workshop. No addresses or link tokens stored.
CREATE TABLE IF NOT EXISTS guest_workshop_reminders (
  reminder_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  workshop_id BIGINT UNSIGNED NOT NULL,
  opted_in BOOLEAN NOT NULL DEFAULT FALSE,
  due_at DATETIME(3) NOT NULL,
  status ENUM('pending','sent','skipped') NOT NULL DEFAULT 'pending',
  sent_at DATETIME(3) NULL,
  UNIQUE KEY guest_workshop_once (user_id, workshop_id),
  INDEX reminders_due (status, due_at)
) ENGINE=InnoDB;
