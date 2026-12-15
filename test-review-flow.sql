-- ============================================================
-- Data uji cepat: alur "pesanan selesai -> rating -> voucher"
-- Jalankan setelah rewards.sql:
--   mysql -u root kueku < test-review-flow.sql
--
-- Akun uji : tester@kueku.com / buyer123
-- Pesanan  : KUEKU-TEST-RATING-001 (3 item, sudah Selesai)
-- ============================================================

USE kueku;

SET @email := 'tester@kueku.com';

-- Hapus pesanan uji lama (order_items ikut terhapus via ON DELETE CASCADE)
DELETE FROM orders WHERE order_code = 'KUEKU-TEST-RATING-001';

-- Akun pembeli uji. Hash di bawah = password "buyer123".
INSERT INTO users (name, email, password, role, producer_id)
SELECT 'Tester Voucher', @email,
       '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC',
       'buyer', NULL
WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = @email);

UPDATE users
SET name = 'Tester Voucher',
    password = '$2y$10$1J6TZdLGDbRhIY46cTYWcuKe82jJVylLLXOw2f60lMwhNUpznqkXC',
    role = 'buyer',
    producer_id = NULL
WHERE email = @email;

SET @tester_id  := (SELECT id FROM users WHERE email = @email);
SET @subtotal   := (SELECT COALESCE(SUM(price), 0) FROM products WHERE id IN (1, 2, 3));
SET @item_count := (SELECT COUNT(*) FROM products WHERE id IN (1, 2, 3));

-- order_date 80 detik lalu -> dihitung Selesai oleh helper status
INSERT INTO orders (
    order_code, user_id, subtotal, discount, shipping, total, total_items,
    voucher_code, payment_method, recipient_name, phone, address, city, address_note,
    status, order_date
) VALUES (
    'KUEKU-TEST-RATING-001', @tester_id, @subtotal, 0, 0, @subtotal, @item_count,
    NULL, 'cod', 'Tester Voucher', '081234567890', 'Jl. Uji Coba No. 1', 'Jakarta Selatan', NULL,
    'Diproses', NOW() - INTERVAL 80 SECOND
);

SET @order_id := (SELECT id FROM orders WHERE order_code = 'KUEKU-TEST-RATING-001');

INSERT INTO order_items (order_id, product_id, product_name, price, quantity, subtotal)
SELECT @order_id, p.id, p.name, p.price, 1, p.price
FROM products p
WHERE p.id IN (1, 2, 3);
