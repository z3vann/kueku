<?php
/**
 * API Health — cek koneksi database untuk indikator status di UI
 * GET → { ok, db, server, counts: { products, producers, users, orders, vouchers } }
 */

declare(strict_types=1);

require __DIR__ . '/../config/database.php';

try {
    $pdo   = db();
    $stmt  = $pdo->query('SELECT DATABASE() AS db, VERSION() AS version');
    $info  = $stmt->fetch();

    $counts = [];
    foreach (['products', 'producers', 'users', 'orders', 'vouchers'] as $table) {
        $counts[$table] = (int)$pdo->query('SELECT COUNT(*) FROM `' . $table . '`')->fetchColumn();
    }

    json_response([
        'ok'     => true,
        'db'     => $info['db'] ?? DB_NAME,
        'server' => 'MySQL ' . ($info['version'] ?? ''),
        'counts' => $counts,
    ]);
} catch (PDOException $e) {
    json_response([
        'ok'    => false,
        'error' => 'Koneksi database gagal. Pastikan MySQL Laragon menyala & database "' . DB_NAME . '" sudah di-import.',
    ], 503);
}
