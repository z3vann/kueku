<?php
/**
 * API Pengembalian Barang (komplain "barang tidak sesuai pesanan")
 * GET  ?scope=mine|sales  -> daftar pengajuan (pembeli: miliknya, penjual: produknya, admin: semua)
 * POST ?action=create     -> pembeli mengajukan pengembalian untuk satu item pesanan
 * POST ?action=review     -> penjual/admin menyetujui atau menolak pengajuan
 */

declare(strict_types=1);

require __DIR__ . '/../config/database.php';

const REFUND_CATEGORIES = [
    'Kemasan rusak',
    'Isi tidak sesuai deskripsi',
    'Salah kirim produk',
    'Basi / tidak layak',
    'Jumlah kurang',
    'Lainnya',
];

const REFUND_STATUSES = ['Menunggu Peninjauan', 'Disetujui', 'Ditolak'];

const REFUND_DIKIRIM_AFTER = 30; // detik, sama dengan simulasi di orders.php

$method = $_SERVER['REQUEST_METHOD'];
$user   = require_login();
$pdo    = db();

/* ---------- HELPER ---------- */

function order_status_now(array $order): string
{
    if ($order['status'] === 'Batal') {
        return 'Batal';
    }
    $elapsed = time() - strtotime((string)$order['order_date']);
    if ($elapsed >= 70) return 'Selesai';
    if ($elapsed >= REFUND_DIKIRIM_AFTER) return 'Dikirim';
    return 'Diproses';
}

function refund_row_payload(array $row): array
{
    return [
        'id'              => (int)$row['id'],
        'order_item_id'   => (int)$row['order_item_id'],
        'order_id'        => (int)$row['order_id'],
        'order_code'      => $row['order_code'],
        'product_id'      => $row['product_id'] !== null ? (int)$row['product_id'] : null,
        'product_name'    => $row['product_name'],
        'image'           => $row['image'] ?? 'img/products/kue-lapis.jpg',
        'quantity'        => (int)$row['quantity'],
        'price'           => (int)$row['price'],
        'subtotal'        => (int)$row['subtotal'],
        'buyer_name'      => $row['buyer_name'] ?? '-',
        'producer_id'     => $row['producer_id'] !== null ? (int)$row['producer_id'] : null,
        'producer_name'   => $row['producer_name'] ?? '-',
        'category'        => $row['category'] ?? 'Lainnya',
        'reason'          => $row['reason'],
        'status'          => $row['status'],
        'seller_note'     => $row['seller_note'] ?? '',
        'requested_at'    => $row['requested_at'],
        'reviewed_at'     => $row['reviewed_at'],
        'can_review'      => $row['status'] === 'Menunggu Peninjauan',
    ];
}

const REFUND_SELECT = "SELECT r.*, oi.order_id, oi.product_id, oi.product_name, oi.quantity, oi.price, oi.subtotal,
                              o.order_code, o.order_date, u.name AS buyer_name,
                              p.image, p.producer_id, pr.name AS producer_name
                       FROM refund_requests r
                       JOIN order_items oi ON oi.id = r.order_item_id
                       JOIN orders o ON o.id = oi.order_id
                       LEFT JOIN users u ON u.id = o.user_id
                       LEFT JOIN products p ON p.id = oi.product_id
                       LEFT JOIN producers pr ON pr.id = p.producer_id";

/* ---------- DAFTAR PENGAJUAN ---------- */
if ($method === 'GET') {
    $scope = (string)($_GET['scope'] ?? '');

    if ($user['role'] === 'admin') {
        $stmt = $pdo->query(REFUND_SELECT . ' ORDER BY r.requested_at DESC, r.id DESC');
        $rows = $stmt->fetchAll();
    } elseif ($user['role'] === 'producer' && $scope !== 'mine') {
        if (empty($user['producer_id'])) {
            json_response(['ok' => true, 'refunds' => [], 'summary' => ['pending' => 0, 'approved' => 0, 'rejected' => 0, 'total' => 0]]);
        }
        $stmt = $pdo->prepare(REFUND_SELECT . ' WHERE p.producer_id = ? ORDER BY r.requested_at DESC, r.id DESC');
        $stmt->execute([(int)$user['producer_id']]);
        $rows = $stmt->fetchAll();
    } else {
        $stmt = $pdo->prepare(REFUND_SELECT . ' WHERE o.user_id = ? ORDER BY r.requested_at DESC, r.id DESC');
        $stmt->execute([(int)$user['id']]);
        $rows = $stmt->fetchAll();
    }

    $summary = ['pending' => 0, 'approved' => 0, 'rejected' => 0, 'total' => count($rows)];
    foreach ($rows as $row) {
        if ($row['status'] === 'Menunggu Peninjauan') $summary['pending']++;
        elseif ($row['status'] === 'Disetujui') $summary['approved']++;
        elseif ($row['status'] === 'Ditolak') $summary['rejected']++;
    }

    json_response([
        'ok'        => true,
        'refunds'   => array_map('refund_row_payload', $rows),
        'summary'   => $summary,
        'categories'=> REFUND_CATEGORIES,
    ]);
}

/* ---------- AKSI ---------- */
$action = (string)($_GET['action'] ?? '');
$in = request_json();

/* ---------- PENGAJUAN PEMBELI ---------- */
if ($method === 'POST' && $action === 'create') {
    $orderItemId = (int)($in['order_item_id'] ?? 0);
    $category    = trim((string)($in['category'] ?? 'Lainnya'));
    $reason      = trim((string)($in['reason'] ?? ''));

    if ($orderItemId <= 0) {
        json_response(['ok' => false, 'error' => 'Item pesanan tidak valid.'], 400);
    }
    if (!in_array($category, REFUND_CATEGORIES, true)) {
        $category = 'Lainnya';
    }

    $panjang = function_exists('mb_strlen') ? mb_strlen($reason) : strlen($reason);
    if ($panjang < 10) {
        json_response(['ok' => false, 'error' => 'Ceritakan dulu masalahnya (minimal 10 karakter).'], 400);
    }
    if ($panjang > 1000) {
        json_response(['ok' => false, 'error' => 'Keterangan maksimal 1000 karakter.'], 400);
    }

    $stmt = $pdo->prepare(
        'SELECT oi.*, o.user_id AS buyer_id, o.status AS order_status, o.order_date, o.order_code
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE oi.id = ? LIMIT 1'
    );
    $stmt->execute([$orderItemId]);
    $item = $stmt->fetch();

    if (!$item) {
        json_response(['ok' => false, 'error' => 'Item pesanan tidak ditemukan.'], 404);
    }
    if ((int)$item['buyer_id'] !== (int)$user['id']) {
        json_response(['ok' => false, 'error' => 'Item ini bukan bagian dari pesanan Anda.'], 403);
    }

    $statusNow = order_status_now(['status' => $item['order_status'], 'order_date' => $item['order_date']]);
    if ($statusNow === 'Batal') {
        json_response(['ok' => false, 'error' => 'Pesanan dibatalkan, tidak bisa mengajukan pengembalian.'], 400);
    }

    $stmt = $pdo->prepare('SELECT id FROM refund_requests WHERE order_item_id = ? LIMIT 1');
    $stmt->execute([$orderItemId]);
    if ($stmt->fetchColumn()) {
        json_response(['ok' => false, 'error' => 'Item ini sudah pernah diajukan pengembalian.'], 409);
    }

    try {
        $stmt = $pdo->prepare(
            'INSERT INTO refund_requests (order_item_id, user_id, category, reason)
             VALUES (?, ?, ?, ?)'
        );
        $stmt->execute([$orderItemId, (int)$user['id'], $category, $reason]);
        $newId = (int)$pdo->lastInsertId();
    } catch (Throwable $e) {
        json_response(['ok' => false, 'error' => 'Gagal menyimpan pengajuan: ' . $e->getMessage()], 500);
    }

    $stmt = $pdo->prepare(REFUND_SELECT . ' WHERE r.id = ? LIMIT 1');
    $stmt->execute([$newId]);

    json_response([
        'ok'      => true,
        'message' => 'Pengajuan pengembalian dikirim ke penjual.',
        'refund'  => refund_row_payload($stmt->fetch()),
    ], 201);
}

/* ---------- TINJAUAN PENJUAL / ADMIN ---------- */
if ($method === 'POST' && $action === 'review') {
    if ($user['role'] !== 'producer' && $user['role'] !== 'admin') {
        json_response(['ok' => false, 'error' => 'Hanya penjual yang bisa meninjau pengajuan.'], 403);
    }

    $id         = (int)($in['id'] ?? 0);
    $status     = trim((string)($in['status'] ?? ''));
    $sellerNote = trim((string)($in['seller_note'] ?? ''));

    if ($id <= 0) {
        json_response(['ok' => false, 'error' => 'Pengajuan tidak valid.'], 400);
    }
    if (!in_array($status, ['Disetujui', 'Ditolak'], true)) {
        json_response(['ok' => false, 'error' => 'Status tinjauan harus Disetujui atau Ditolak.'], 400);
    }
    $panjang = function_exists('mb_strlen') ? mb_strlen($sellerNote) : strlen($sellerNote);
    if ($panjang > 500) {
        json_response(['ok' => false, 'error' => 'Catatan penjual maksimal 500 karakter.'], 400);
    }

    $stmt = $pdo->prepare(
        'SELECT r.*, oi.quantity, p.producer_id
         FROM refund_requests r
         JOIN order_items oi ON oi.id = r.order_item_id
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE r.id = ? LIMIT 1'
    );
    $stmt->execute([$id]);
    $refund = $stmt->fetch();

    if (!$refund) {
        json_response(['ok' => false, 'error' => 'Pengajuan tidak ditemukan.'], 404);
    }
    if ($user['role'] === 'producer'
        && (int)($refund['producer_id'] ?? -1) !== (int)($user['producer_id'] ?? -2)) {
        json_response(['ok' => false, 'error' => 'Pengajuan ini bukan untuk produk Anda.'], 403);
    }
    if ($refund['status'] !== 'Menunggu Peninjauan') {
        json_response(['ok' => false, 'error' => 'Pengajuan ini sudah ditinjau.'], 400);
    }

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare(
            'UPDATE refund_requests
             SET status = ?, seller_note = ?, reviewed_at = NOW()
             WHERE id = ? AND status = ?'
        );
        $stmt->execute([$status, $sellerNote !== '' ? $sellerNote : null, $id, 'Menunggu Peninjauan']);
        if ($stmt->rowCount() === 0) {
            $pdo->rollBack();
            json_response(['ok' => false, 'error' => 'Pengajuan ini sudah ditinjau.'], 400);
        }

        // Disetujui: barang kembali ke stok penjual, jumlah terjual dikoreksi.
        if ($status === 'Disetujui' && !empty($refund['producer_id'])) {
            $stmt = $pdo->prepare(
                'UPDATE products
                 SET stock = stock + ?, sold = GREATEST(sold - ?, 0)
                 WHERE id = (SELECT product_id FROM order_items WHERE id = ?)'
            );
            $stmt->execute([(int)$refund['quantity'], (int)$refund['quantity'], (int)$refund['order_item_id']]);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(['ok' => false, 'error' => 'Gagal menyimpan tinjauan: ' . $e->getMessage()], 500);
    }

    $stmt = $pdo->prepare(REFUND_SELECT . ' WHERE r.id = ? LIMIT 1');
    $stmt->execute([$id]);

    json_response([
        'ok'      => true,
        'message' => $status === 'Disetujui'
            ? 'Pengembalian disetujui. Stok produk dikembalikan ke penjual.'
            : 'Pengajuan pengembalian ditolak.',
        'refund'  => refund_row_payload($stmt->fetch()),
    ]);
}

json_response(['ok' => false, 'error' => 'Metode atau aksi tidak diizinkan.'], 405);
