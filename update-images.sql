-- ============================================================
-- UPDATE: foto asli produk + avatar monogram + hapus data test
-- Jalankan: mysql -u root kueku < update-images.sql
-- ============================================================

USE kueku;

ALTER TABLE products  MODIFY image VARCHAR(255) DEFAULT 'img/products/kue-lapis.jpg';
ALTER TABLE producers MODIFY image VARCHAR(255) DEFAULT 'img/producers/default.svg';

-- Avatar monogram produser (bukan emoji)
UPDATE producers SET image = CASE id
    WHEN 1 THEN 'img/producers/ibu-siti.svg'
    WHEN 2 THEN 'img/producers/bu-dewi.svg'
    WHEN 3 THEN 'img/producers/ibu-rina.svg'
    WHEN 4 THEN 'img/producers/bu-lilis.svg'
    ELSE 'img/producers/default.svg'
END;

-- Foto asli produk (Wikimedia Commons, lihat README bagian Kredit Foto)
UPDATE products SET image = CASE id
    WHEN 1  THEN 'img/products/kue-lapis.jpg'
    WHEN 2  THEN 'img/products/kue-lumpur.jpg'
    WHEN 3  THEN 'img/products/kue-bugis.jpg'
    WHEN 4  THEN 'img/products/putri-salju.jpg'
    WHEN 5  THEN 'img/products/kue-nastar.jpg'
    WHEN 6  THEN 'img/products/kue-semprong.jpg'
    WHEN 7  THEN 'img/products/kue-cubit.jpg'
    WHEN 8  THEN 'img/products/pisang-goreng.jpg'
    WHEN 9  THEN 'img/products/kue-klepon.jpg'
    WHEN 10 THEN 'img/products/kue-semprit.jpg'
    WHEN 11 THEN 'img/products/kue-pancong.jpg'
    WHEN 12 THEN 'img/products/bolu-gulung.jpg'
    ELSE 'img/products/kue-lapis.jpg'
END;

-- Sisa emoji apa pun (produk uji lama) diganti default
UPDATE products SET image = 'img/products/kue-lapis.jpg'
 WHERE image NOT LIKE 'img/%' AND image NOT LIKE 'http%';
UPDATE producers SET image = 'img/producers/default.svg'
 WHERE image NOT LIKE 'img/%' AND image NOT LIKE 'http%';

-- ---------- HAPUS DATA TEST ----------
-- produk uji: "esteh" (id 14), "kue" (id 15)
-- riwayat pesanan tetap ada — FK order_items.product_id ON DELETE SET NULL
DELETE FROM products WHERE id IN (14, 15);

-- produsen uji "LabaMetric" (id 6) + akun uji rapabau
UPDATE users SET producer_id = NULL WHERE producer_id = 6;
DELETE FROM users WHERE email = 'rapa@kueku.com';
DELETE FROM producers WHERE id = 6;

-- raporkan ulang jumlah produk tiap produsen
UPDATE producers pr SET product_count = (SELECT COUNT(*) FROM products p WHERE p.producer_id = pr.id);
