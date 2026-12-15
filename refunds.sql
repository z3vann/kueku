-- ============================================================
-- Migrasi: pengembalian / komplain pesanan (barang tidak sesuai)
-- Jalankan sekali di phpMyAdmin (database `kueku`) atau:
--   mysql -u root kueku < refunds.sql
-- ============================================================

USE kueku;

-- ---------- TABEL PENGAJUAN PENGEMBALIAN ----------
CREATE TABLE IF NOT EXISTS refund_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_item_id INT NOT NULL,
    user_id INT NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'Lainnya',
    reason VARCHAR(1000) NOT NULL,
    status ENUM('Menunggu Peninjauan','Disetujui','Ditolak') NOT NULL DEFAULT 'Menunggu Peninjauan',
    seller_note VARCHAR(500) DEFAULT NULL,
    requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME DEFAULT NULL,
    UNIQUE KEY uq_refund_order_item (order_item_id),
    KEY idx_refund_status (status),
    CONSTRAINT fk_refund_order_item FOREIGN KEY (order_item_id)
        REFERENCES order_items(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_refund_user FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- Tabel lama mungkin sudah ada tanpa kolom `category` -> tambahkan bila belum ada.
SET @has_category := (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'refund_requests'
      AND column_name = 'category'
);
SET @ddl := IF(
    @has_category = 0,
    'ALTER TABLE refund_requests ADD COLUMN category VARCHAR(40) NOT NULL DEFAULT ''Lainnya'' AFTER user_id',
    'SELECT 1'
);
PREPARE add_category FROM @ddl;
EXECUTE add_category;
DEALLOCATE PREPARE add_category;
