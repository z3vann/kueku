-- ============================================================
-- Database: kueku (Marketplace Kue Tradisional)
-- Untuk phpMyAdmin / MySQL (Laragon)
-- Import: mysql -u root < kueku.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS kueku
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE kueku;

-- ---------- TABEL PRODUSER ----------
CREATE TABLE IF NOT EXISTS producers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    specialty VARCHAR(150) DEFAULT NULL,
    location VARCHAR(100) DEFAULT NULL,
    image VARCHAR(255) DEFAULT 'img/producers/default.svg',
    rating DECIMAL(2,1) DEFAULT 0.0,
    product_count INT DEFAULT 0,
    since YEAR DEFAULT NULL
) ENGINE=InnoDB;

-- ---------- TABEL PENGGUNA ----------
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('buyer','producer','admin') NOT NULL DEFAULT 'buyer',
    producer_id INT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_producer FOREIGN KEY (producer_id)
        REFERENCES producers(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------- TABEL PRODUK ----------
CREATE TABLE IF NOT EXISTS products (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    category ENUM('basah','kering','goreng') NOT NULL,
    producer_id INT DEFAULT NULL,
    price INT UNSIGNED NOT NULL,
    rating DECIMAL(2,1) DEFAULT 0.0,
    reviews INT UNSIGNED DEFAULT 0,
    stock INT UNSIGNED DEFAULT 0,
    sold INT UNSIGNED DEFAULT 0,
    image VARCHAR(255) DEFAULT 'img/products/kue-lapis.jpg',
    badge VARCHAR(30) DEFAULT NULL,
    description TEXT DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_products_producer FOREIGN KEY (producer_id)
        REFERENCES producers(id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_category (category),
    INDEX idx_name (name)
) ENGINE=InnoDB;

-- ---------- TABEL VOUCHER ----------
CREATE TABLE IF NOT EXISTS vouchers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    type ENUM('percent','flat','shipping') NOT NULL,
    value INT UNSIGNED NOT NULL DEFAULT 0,
    min_spend INT UNSIGNED NOT NULL DEFAULT 0,
    label VARCHAR(100) DEFAULT NULL,
    owner_user_id INT DEFAULT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

-- ---------- TABEL PESANAN ----------
CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_code VARCHAR(30) NOT NULL UNIQUE,
    user_id INT DEFAULT NULL,
    subtotal INT UNSIGNED NOT NULL DEFAULT 0,
    discount INT UNSIGNED NOT NULL DEFAULT 0,
    shipping INT UNSIGNED NOT NULL DEFAULT 0,
    total INT UNSIGNED NOT NULL DEFAULT 0,
    total_items INT UNSIGNED NOT NULL DEFAULT 0,
    voucher_code VARCHAR(30) DEFAULT NULL,
    payment_method VARCHAR(20) DEFAULT NULL,
    recipient_name VARCHAR(100) DEFAULT NULL,
    phone VARCHAR(20) DEFAULT NULL,
    address TEXT DEFAULT NULL,
    city VARCHAR(100) DEFAULT NULL,
    address_note VARCHAR(255) DEFAULT NULL,
    status ENUM('Menunggu Pembayaran','Diproses','Dikirim','Selesai','Batal')
        NOT NULL DEFAULT 'Menunggu Pembayaran',
    order_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_orders_user FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE SET NULL ON UPDATE CASCADE,
    INDEX idx_status (status)
) ENGINE=InnoDB;

-- ---------- TABEL ITEM PESANAN ----------
CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    product_id INT DEFAULT NULL,
    product_name VARCHAR(100) NOT NULL,
    price INT UNSIGNED NOT NULL,
    quantity INT UNSIGNED NOT NULL DEFAULT 1,
    subtotal INT UNSIGNED NOT NULL DEFAULT 0,
    CONSTRAINT fk_items_order FOREIGN KEY (order_id)
        REFERENCES orders(id) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_items_product FOREIGN KEY (product_id)
        REFERENCES products(id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ---------- TABEL ULASAN / RATING ----------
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

-- ---------- GALERI FOTO ULASAN (maks 3 foto per ulasan) ----------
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

-- ============================================================
-- DATA AWAL
-- ============================================================

INSERT INTO producers (id, name, specialty, location, image, rating, product_count, since) VALUES
(1, 'Ibu Siti',  'Kue Lapis & Kue Basah',        'Jakarta Selatan', 'img/producers/ibu-siti.svg', 4.9, 3, 2022),
(2, 'Bu Dewi',   'Kue Bugis & Kue Tradisional',  'Jakarta Timur',   'img/producers/bu-dewi.svg',  4.8, 2, 2023),
(3, 'Ibu Rina',  'Kue Kering & Nastar',          'Jakarta Utara',   'img/producers/ibu-rina.svg', 4.9, 4, 2021),
(4, 'Bu Lilis',  'Kue Goreng & Cubit',           'Jakarta Barat',   'img/producers/bu-lilis.svg', 4.6, 3, 2023);

INSERT INTO products (id, name, category, producer_id, price, rating, reviews, stock, sold, image, badge, description) VALUES
(1,  'Kue Lapis',         'basah',  1, 25000, 4.8, 45, 18, 132, 'img/products/kue-lapis.jpg',      'populer',     'Kue lapis legit dengan 7 lapisan warna-warni.'),
(2,  'Kue Lumpur',        'basah',  1, 18000, 4.6, 32, 24,  87, 'img/products/kue-lumpur.jpg',     NULL,          'Kue lumpur kentang lembut dengan topping kismis.'),
(3,  'Kue Bugis',         'basah',  2, 20000, 4.9, 58, 15, 164, 'img/products/kue-bugis.jpg',      'best seller', 'Kue bugis isi unti kelapa, dibungkus daun pisang.'),
(4,  'Putri Salju',       'kering', 3, 30000, 4.7, 39, 20,  96, 'img/products/putri-salju.jpg',    NULL,          'Kue kering lembut dengan taburan gula halus.'),
(5,  'Kue Nastar',        'kering', 3, 35000, 4.9, 67, 12, 210, 'img/products/kue-nastar.jpg',     'favorit',     'Kue nastar dengan selai nanas homemade.'),
(6,  'Kue Semprong',      'kering', 3, 22000, 4.5, 28, 30,  64, 'img/products/kue-semprong.jpg',   NULL,          'Kue semprong renyah dengan rasa gurih.'),
(7,  'Kue Cubit',         'goreng', 4, 15000, 4.4, 22, 10,  58, 'img/products/kue-cubit.jpg',      NULL,          'Kue cubit mini dengan topping meses dan keju.'),
(8,  'Kue Pisang Goreng', 'goreng', 4, 12000, 4.3, 19, 25, 143, 'img/products/pisang-goreng.jpg',  NULL,          'Pisang goreng crispy dengan taburan gula.'),
(9,  'Kue Klepon',        'basah',  2, 16000, 4.8, 41, 22, 175, 'img/products/kue-klepon.jpg',     'populer',     'Klepon hijau isi gula merah, balutan kelapa.'),
(10, 'Kue Semprit',       'kering', 3, 28000, 4.6, 34, 16,  72, 'img/products/kue-semprit.jpg',    NULL,          'Kue semprit dengan bentuk bunga yang cantik.'),
(11, 'Kue Pancong',       'goreng', 4, 13000, 4.5, 26,  0,  89, 'img/products/kue-pancong.jpg',    NULL,          'Kue pancong gurih dengan topping cokelat.'),
(12, 'Kue Bolu Gulung',   'basah',  1, 27000, 4.7, 36, 14, 108, 'img/products/bolu-gulung.jpg',    NULL,          'Bolu gulung lembut dengan filling selai strawberry.');

-- Password disimpan sebagai hash bcrypt (password_hash PHP)
-- Akun demo: siti@kueku.com / siti123 · dewi@kueku.com / dewi123 · fatin@kueku.com / fatin123
INSERT INTO users (id, name, email, password, role, producer_id) VALUES
(1, 'Ibu Siti', 'siti@kueku.com',  '$2y$10$njZEGAFlvqYFKn.awFZM6u/7MCLkUBaI5ehEMNcA6wfVYiR3fGuM6',  'producer', 1),
(2, 'Bu Dewi',  'dewi@kueku.com',  '$2y$10$LRvhqjDT9Z/0y61QmqBoXueA6CcsLYPeIqoJFNepxFOPYoltgxN1q',  'producer', 2),
(3, 'Ibu Rina', 'rina@kueku.com',  '$2y$10$pKFKyj4UUtPtVzcocspAreakGBXQGrycSENqDqPldr6M/1.s5qpyS',  'producer', 3),
(4, 'Bu Lilis', 'lilis@kueku.com', '$2y$10$80Ot/kzVnoEpv4P.GxQjouEwKE2EgqCETBhbC1lV7n4T0q9ITa9ZG',  'producer', 4),
(5, 'Fatin',    'fatin@kueku.com', '$2y$10$lSX2Rm9bYWhpqPegA1sI5u3Zjf1eJTHCbyrc/uM2Ox7dGjBWGAm92',  'admin',    NULL),
-- Akun pembeli demo (password: buyer123)
(6, 'Budi Santoso',   'budi@kueku.com', '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC', 'buyer', NULL),
(7, 'Ani Rahmawati',  'ani@kueku.com',  '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC', 'buyer', NULL),
(8, 'Rudi Hartono',   'rudi@kueku.com', '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC', 'buyer', NULL),
(9, 'Sari Wulandari', 'sari@kueku.com', '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC', 'buyer', NULL);

INSERT INTO vouchers (code, type, value, min_spend, label) VALUES
('KUEKU10',      'percent',  10,      0,     'Diskon 10%'),
('KUEKU20',      'percent',  20,      100000,'Diskon 20%'),
('ONGKIRGRATIS', 'shipping', 0,       0,     'Gratis Ongkir'),
('HEMAT50',      'flat',     50000,   150000,'Potongan Rp50.000');

-- ---------- ULASAN AWAL ----------
INSERT INTO reviews (product_id, user_id, user_name, rating, comment, verified_purchase) VALUES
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
-- Sama dengan api/reviews.php: produk dengan sedikit ulasan tidak
-- langsung dianggap sempurna. (jumlah bintang + 4.2 x 4) / (ulasan + 4)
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
