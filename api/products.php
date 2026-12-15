<?php
/**
 * API Produk
 * GET    → daftar produk (gabungan data produser)
 * POST   → tambah produk (khusus producer/admin yang login)
 * DELETE → hapus produk (pemilik / admin)
 */

declare(strict_types=1);

require __DIR__ . '/../config/database.php';

$method = $_SERVER['REQUEST_METHOD'];

/* ---------- LIST ---------- */
if ($method === 'GET') {
    $stmt = db()->query(
        'SELECT p.*, pr.name AS producer
         FROM products p
         LEFT JOIN producers pr ON pr.id = p.producer_id
         ORDER BY p.id ASC'
    );
    json_response(['ok' => true, 'products' => $stmt->fetchAll()]);
}

$user = require_login();
$pdo = db();

/* ---------- CREATE ---------- */
if ($method === 'POST') {
    $in = request_json();

    $name        = trim((string)($in['name'] ?? ''));
    $category    = in_array($in['category'] ?? '', ['basah', 'kering', 'goreng'], true) ? $in['category'] : '';
    $price       = (int)($in['price'] ?? 0);
    $image       = trim((string)($in['image'] ?? ''));
    $description = trim((string)($in['description'] ?? ''));
    $badge       = trim((string)($in['badge'] ?? '')) ?: null;
    $stock       = max(0, (int)($in['stock'] ?? 0));

    if ($name === '' || $category === '' || $price <= 0 || $image === '' || $description === '') {
        json_response(['ok' => false, 'error' => 'Semua field wajib diisi dengan benar.'], 400);
    }
    if (strlen($image) > 255) {
        json_response(['ok' => false, 'error' => 'URL foto terlalu panjang (maks 255 karakter).'], 400);
    }
    if (!preg_match('#^(https?://|img/)#i', $image)) {
        json_response(['ok' => false, 'error' => 'Foto harus berupa URL https://... atau path img/...'], 400);
    }

    // producer_id dari user login; admin boleh menentukan producer_id
    $producerId = $user['producer_id'] ?? null;
    if ($user['role'] === 'admin' && !empty($in['producer_id'])) {
        $producerId = (int)$in['producer_id'];
    }

    if ($user['role'] === 'producer' && !$producerId) {
        // buat data produser bila belum ada
        $stmt = $pdo->prepare('INSERT INTO producers (name, specialty, location, image, rating, product_count, since) VALUES (?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([$user['name'], 'Produser Baru', 'Indonesia', 'img/producers/default.svg', 0, 0, (int)date('Y')]);
        $producerId = (int)$pdo->lastInsertId();

        $stmt = $pdo->prepare('UPDATE users SET producer_id = ? WHERE id = ?');
        $stmt->execute([$producerId, $user['id']]);
        $_SESSION['user']['producer_id'] = $producerId;
        $_SESSION['user']['producer_name'] = $user['name'];
    }

    try {
        $stmt = $pdo->prepare(
            'INSERT INTO products (name, category, producer_id, price, rating, reviews, stock, sold, image, badge, description)
             VALUES (?, ?, ?, ?, 0.0, 0, ?, 0, ?, ?, ?)'
        );
        $stmt->execute([$name, $category, $producerId, $price, $stock, $image, $badge, $description]);
        $newId = (int)$pdo->lastInsertId();

        if ($producerId) {
            $pdo->prepare('UPDATE producers SET product_count = (SELECT COUNT(*) FROM products WHERE producer_id = ?) WHERE id = ?')
                ->execute([$producerId, $producerId]);
        }
    } catch (Throwable $e) {
        json_response(['ok' => false, 'error' => 'Gagal menyimpan produk: ' . $e->getMessage()], 500);
    }

    json_response(['ok' => true, 'id' => $newId, 'message' => 'Produk "' . $name . '" berhasil diupload!'], 201);
}

/* ---------- DELETE ---------- */
if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if ($id <= 0) {
        json_response(['ok' => false, 'error' => 'ID produk tidak valid.'], 400);
    }

    $stmt = $pdo->prepare('SELECT * FROM products WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $product = $stmt->fetch();

    if (!$product) {
        json_response(['ok' => false, 'error' => 'Produk tidak ditemukan.'], 404);
    }

    $isOwner = $product['producer_id'] !== null
        && (int)$product['producer_id'] === (int)($user['producer_id'] ?? -1);
    if ($user['role'] !== 'admin' && !$isOwner) {
        json_response(['ok' => false, 'error' => 'Anda tidak punya akses menghapus produk ini.'], 403);
    }

    $producerId = $product['producer_id'] !== null ? (int)$product['producer_id'] : null;
    $pdo->prepare('DELETE FROM products WHERE id = ?')->execute([$id]);

    if ($producerId) {
        $pdo->prepare('UPDATE producers SET product_count = (SELECT COUNT(*) FROM products WHERE producer_id = ?) WHERE id = ?')
            ->execute([$producerId, $producerId]);
    }

    json_response(['ok' => true, 'message' => 'Produk "' . $product['name'] . '" dihapus']);
}

json_response(['ok' => false, 'error' => 'Metode tidak diizinkan.'], 405);
