-- ============================================================
-- Migrasi: voucher hadiah setelah pembeli memberi rating
-- Jalankan sekali di phpMyAdmin (database `kueku`) atau:
--   mysql -u root kueku < rewards.sql
-- ============================================================

USE kueku;

-- ---------- KEPEMILIKAN VOUCHER ----------
-- NULL  = voucher umum (bisa dipakai siapa saja)
-- terisi = voucher hadiah milik satu pembeli
SET @has_owner := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'vouchers'
      AND COLUMN_NAME = 'owner_user_id'
);
SET @ddl := IF(
    @has_owner = 0,
    'ALTER TABLE vouchers ADD COLUMN owner_user_id INT DEFAULT NULL',
    'SELECT 1'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------- TABEL HADIAH ULASAN ----------
CREATE TABLE IF NOT EXISTS review_rewards (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    order_id INT NOT NULL,
    product_id INT DEFAULT NULL,
    code VARCHAR(30) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_reward_order_user (order_id, user_id),
    KEY idx_reward_user (user_id),
    CONSTRAINT fk_reward_user FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_reward_order FOREIGN KEY (order_id)
        REFERENCES orders(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_reward_product FOREIGN KEY (product_id)
        REFERENCES products(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;
