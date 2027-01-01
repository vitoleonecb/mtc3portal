-- One reusable Stripe PaymentIntent per user and showcase. Apply before deploying
-- the purchase endpoint change. Existing tickets do not need backfilling.
CREATE TABLE IF NOT EXISTS showcase_ticket_payment_attempts (
    showcase_id INT NOT NULL,
    user_id INT NOT NULL,
    stripe_payment_intent_id VARCHAR(255) DEFAULT NULL,
    stripe_idempotency_key VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (showcase_id, user_id),
    FOREIGN KEY (showcase_id) REFERENCES showcases(showcase_id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);
