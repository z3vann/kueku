-- ============================================================
-- Migrasi: fitur rating & ulasan pembeli
-- Jalankan sekali di phpMyAdmin (database `kueku`) atau:
--   mysql -u root kueku < reviews.sql
-- ============================================================

USE kueku;

-- ---------- TABEL ULASAN ----------
CREATE TABLE IF NOT EXISTS reviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    user_id INT DEFAULT NULL,
    user_name VARCHAR(100) NOT NULL,
    rating TINYINT UNSIGNED NOT NULL,
    comment VARCHAR(500) DEFAULT NULL,
    photo VARCHAR(255) DEFAULT NULL,
    verified_purchase TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_reviews_product FOREIGN KEY (product_id)
        REFERENCES products(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_reviews_user FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
    UNIQUE KEY uniq_review_product_user (product_id, user_id),
    INDEX idx_reviews_product (product_id, created_at)
) ENGINE=InnoDB;

-- ---------- FOTO ULASAN ----------
-- Menambah kolom foto untuk instalasi lama tanpa error saat migrasi diulang.
SET @has_review_photo := (
    SELECT COUNT(*)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'reviews'
      AND COLUMN_NAME = 'photo'
);
SET @ddl := IF(
    @has_review_photo = 0,
    'ALTER TABLE reviews ADD COLUMN photo VARCHAR(255) DEFAULT NULL AFTER comment',
    'SELECT 1'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------- GALERI FOTO ULASAN (maks 3 foto per ulasan) ----------
-- Satu ulasan bisa menyimpan beberapa foto barang. Kolom lama
-- `reviews.photo` tetap dipakai sebagai foto utama (kompatibel).
CREATE TABLE IF NOT EXISTS review_photos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    review_id INT NOT NULL,
    photo VARCHAR(255) NOT NULL,
    sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_review_photos_review FOREIGN KEY (review_id)
        REFERENCES reviews(id) ON DELETE CASCADE ON UPDATE CASCADE,
    INDEX idx_review_photos_review (review_id, sort_order)
) ENGINE=InnoDB;

-- Pindahkan foto lama (satu foto per ulasan) ke galeri baru.
INSERT INTO review_photos (review_id, photo, sort_order)
SELECT r.id, r.photo, 0
FROM reviews r
LEFT JOIN review_photos rp
       ON rp.review_id = r.id AND rp.photo = r.photo
WHERE r.photo IS NOT NULL
  AND r.photo <> ''
  AND rp.id IS NULL;

-- ---------- AKUN PEMBELI DEMO (password: buyer123) ----------
INSERT IGNORE INTO users (id, name, email, password, role, producer_id) VALUES
(6, 'Budi Santoso',   'budi@kueku.com', '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC', 'buyer', NULL),
(7, 'Ani Rahmawati',  'ani@kueku.com',  '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC', 'buyer', NULL),
(8, 'Rudi Hartono',   'rudi@kueku.com', '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC', 'buyer', NULL),
(9, 'Sari Wulandari', 'sari@kueku.com', '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC', 'buyer', NULL);

-- ---------- ULASAN AWAL ----------
INSERT IGNORE INTO reviews (product_id, user_id, user_name, rating, comment, verified_purchase) VALUES
(1,  6, 'Budi Santoso',   5, 'Lapisan warnanya rapi banget, teksturnya lembut dan tidak terlalu manis. Sampai rumah masih wangi pandan.', 1),
(1,  7, 'Ani Rahmawati',  5, 'Favorit keluarga. Anak-anak langsung habis satu loyang.', 1),
(1,  8, 'Rudi Hartono',   4, 'Enak, porsinya pas. Pengiriman agak lama tapi kue tetap utuh.', 0),
(2,  7, 'Ani Rahmawati',  5, 'Topping kismisnya banyak, kentangnya terasa. Lembut banget waktu masih hangat.', 1),
(2,  9, 'Sari Wulandari', 4, 'Manisnya pas buat saya. Kemasan rapi, tidak penyok.', 1),
(3,  6, 'Budi Santoso',   5, 'Unti kelapanya legit dan wangi daun pisang. Ini kue bugis terbaik yang pernah saya coba.', 1),
(3,  7, 'Ani Rahmawati',  5, 'Rasa tradisionalnya dapat, gula merahnya meleleh di tengah.', 1),
(3,  8, 'Rudi Hartono',   4, 'Enak dan kenyal. Semoga stoknya selalu ada.', 0),
(4,  9, 'Sari Wulandari', 5, 'Lumer di mulut, taburan gula halusnya tidak berlebihan.', 1),
(4,  6, 'Budi Santoso',   4, 'Cocok untuk suguhan tamu. Kalengnya juga aman.', 1),
(5,  7, 'Ani Rahmawati',  5, 'Selai nanasnya terasa homemade, tidak terlalu manis. Bikin nagih.', 1),
(5,  8, 'Rudi Hartono',   5, 'Wangi butter-nya kuat, tekstur renyah. Repurchase terus.', 1),
(5,  9, 'Sari Wulandari', 5, 'Pesan buat lebaran, semua suka. Packing aman.', 1),
(6,  6, 'Budi Santoso',   5, 'Renyah dan gurih, cocok ditemani kopi sore.', 1),
(6,  9, 'Sari Wulandari', 4, 'Ada beberapa yang remuk, tapi rasanya tetap enak.', 0),
(7,  7, 'Ani Rahmawati',  4, 'Topping meses dan kejunya banyak. Manisnya lumayan kuat.', 1),
(7,  8, 'Rudi Hartono',   4, 'Bentuknya lucu, anak saya suka. Harus dimakan selagi hangat.', 1),
(8,  6, 'Budi Santoso',   4, 'Pisangnya manis, balutan tepungnya tipis. Pas untuk camilan sore.', 1),
(8,  9, 'Sari Wulandari', 4, 'Porsinya banyak untuk harga segini. Tidak berminyak.', 1),
(9,  7, 'Ani Rahmawati',  5, 'Gula merahnya meledak di mulut, kelapanya segar. Sempurna.', 1),
(9,  8, 'Rudi Hartono',   5, 'Klepon paling enak yang pernah saya beli online. Tidak alot.', 1),
(9,  9, 'Sari Wulandari', 5, 'Wangi pandan asli, bukan perisa. Suka banget.', 1),
(10, 6, 'Budi Santoso',   5, 'Bentuknya cantik, tidak mudah pecah saat dikirim.', 1),
(10, 7, 'Ani Rahmawati',  4, 'Renyah dan tidak terlalu manis. Cocok untuk hampers.', 1),
(11, 8, 'Rudi Hartono',   4, 'Gurih kelapanya terasa, topping cokelatnya lumer.', 1),
(11, 9, 'Sari Wulandari', 5, 'Pesan pagi, sampai masih hangat. Mantap.', 1),
(12, 6, 'Budi Santoso',   5, 'Bolu gulungnya lembut dan selai strawberry-nya seimbang.', 1),
(12, 7, 'Ani Rahmawati',  5, 'Cantik untuk hadiah, rasanya juga enak. Recommended.', 1),
(12, 8, 'Rudi Hartono',   4, 'Manisnya pas, teksturnya empuk. Kemasan kurang rapat saja.', 0);

-- ---------- SINKRONKAN RATING PRODUK (rata-rata Bayesian) ----------
-- Produk dengan sedikit ulasan tidak langsung dianggap sempurna.
-- Rumus sama dengan api/reviews.php: (jumlah bintang + 4.2 x 4) / (ulasan + 4).
UPDATE products p
LEFT JOIN (
    SELECT product_id, COUNT(*) AS total, SUM(rating) AS total_rating
    FROM reviews
    GROUP BY product_id
) r ON r.product_id = p.id
SET p.rating  = CASE
        WHEN COALESCE(r.total, 0) = 0 THEN 0
        ELSE ROUND((COALESCE(r.total_rating, 0) + 4.2 * 4) / (COALESCE(r.total, 0) + 4), 1)
    END,
    p.reviews = COALESCE(r.total, 0);
