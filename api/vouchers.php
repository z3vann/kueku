<?php
/**
 * API Voucher
 * GET  → daftar voucher aktif HANYA untuk admin (pembeli & penjual tidak melihat kode).
 * POST → validasi satu kode voucher saat checkout (pembeli boleh, kode tidak dibocorkan).
 */

declare(strict_types=1);

require __DIR__ . '/../config/database.php';

$method = $_SERVER['REQUEST_METHOD'];
$user   = current_user();
$pdo    = db();

/* ---------- VALIDASI SATU KODE (checkout) ---------- */
if ($method === 'POST') {
    $in   = request_json();
    $code = strtoupper(trim((string)($in['code'] ?? '')));
    $subtotal = (int)($in['subtotal'] ?? 0);

    if ($code === '') {
        json_response(['ok' => false, 'error' => 'Kode voucher kosong.'], 400);
    }

    $userId = $user !== null ? (int)$user['id'] : 0;

    $stmt = $pdo->prepare(
        'SELECT code, type, value, min_spend, label
         FROM vouchers
         WHERE code = ? AND is_active = 1
           AND (owner_user_id IS NULL OR owner_user_id = ?)
         LIMIT 1'
    );
    $stmt->execute([$code, $userId]);
    $v = $stmt->fetch();

    if (!$v) {
        json_response(['ok' => false, 'error' => 'Voucher tidak ditemukan atau sudah tidak berlaku.'], 404);
    }
    if ($subtotal < (int)$v['min_spend']) {
        json_response([
            'ok'    => false,
            'error' => 'Voucher ini minimal belanja Rp' . number_format((int)$v['min_spend'], 0, ',', '.') . '.'
        ], 400);
    }

    json_response(['ok' => true, 'voucher' => [
        'code'      => $v['code'],
        'type'      => $v['type'],
        'value'     => (int)$v['value'],
        'min_spend' => (int)$v['min_spend'],
        'label'     => $v['label'],
    ]]);
}

/* ---------- DAFTAR (admin saja — penjual/pembeli tidak melihat kode) ---------- */
if ($method === 'GET') {
    $isAdmin = $user !== null && ($user['role'] ?? '') === 'admin';
    if (!$isAdmin) {
        json_response(['ok' => true, 'vouchers' => []]);
    }

    $stmt = $pdo->query(
        'SELECT code, type, value, min_spend, label
         FROM vouchers
         WHERE is_active = 1
         ORDER BY id ASC'
    );
    json_response(['ok' => true, 'vouchers' => $stmt->fetchAll()]);
}

json_response(['ok' => false, 'error' => 'Metode tidak diizinkan.'], 405);
