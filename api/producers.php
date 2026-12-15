<?php
/**
 * API Produser — GET daftar produser + jumlah produk nyata
 */

declare(strict_types=1);

require __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_response(['ok' => false, 'error' => 'Metode tidak diizinkan.'], 405);
}

$stmt = db()->query(
    'SELECT pr.*, (SELECT COUNT(*) FROM products p WHERE p.producer_id = pr.id) AS product_count
     FROM producers pr
     ORDER BY pr.id ASC'
);

json_response(['ok' => true, 'producers' => $stmt->fetchAll()]);
