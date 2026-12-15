<?php
/**
 * Helper status pesanan bersama.
 * Status "Selesai" bersifat simulasi berbasis waktu (tidak disimpan ke DB),
 * jadi semua endpoint yang butuh status sekarang wajib memakai helper ini.
 */

declare(strict_types=1);

const STATUS_DIKIRIM_AFTER = 30; // detik sejak order_date
const STATUS_SELESAI_AFTER = 70; // detik sejak order_date

/**
 * Status efektif pesanan saat ini.
 */
function compute_order_status(array $order): string
{
    if (($order['status'] ?? '') === 'Batal') {
        return 'Batal';
    }

    $created = strtotime((string)($order['order_date'] ?? ''));
    if ($created === false) {
        return 'Diproses';
    }

    $elapsed = max(0, time() - $created);
    if ($elapsed >= STATUS_SELESAI_AFTER) {
        return 'Selesai';
    }
    if ($elapsed >= STATUS_DIKIRIM_AFTER) {
        return 'Dikirim';
    }
    return 'Diproses';
}

/**
 * Info hitung mundur menuju status berikutnya.
 * progress = 0..100 untuk tahap yang sedang berjalan.
 */
function order_eta(array $order): array
{
    $status = compute_order_status($order);
    if ($status === 'Batal' || $status === 'Selesai') {
        return [
            'next_status'  => $status,
            'seconds_left' => 0,
            'progress'     => 100,
        ];
    }

    $created = strtotime((string)($order['order_date'] ?? ''));
    if ($created === false) {
        $created = time();
    }
    $elapsed = max(0, time() - $created);

    if ($status === 'Diproses') {
        $secondsLeft = max(0, STATUS_DIKIRIM_AFTER - $elapsed);
        $progress = STATUS_DIKIRIM_AFTER > 0
            ? (int)round(min(100, ($elapsed / STATUS_DIKIRIM_AFTER) * 100))
            : 100;
        return [
            'next_status'  => 'Dikirim',
            'seconds_left' => $secondsLeft,
            'progress'     => $progress,
        ];
    }

    // Dikirim → Selesai
    $span = max(1, STATUS_SELESAI_AFTER - STATUS_DIKIRIM_AFTER);
    $secondsLeft = max(0, STATUS_SELESAI_AFTER - $elapsed);
    $progress = (int)round(min(100, max(0, (($elapsed - STATUS_DIKIRIM_AFTER) / $span) * 100)));

    return [
        'next_status'  => 'Selesai',
        'seconds_left' => $secondsLeft,
        'progress'     => $progress,
    ];
}

/**
 * True bila pesanan sudah berstatus Selesai (termasuk pembelian terverifikasi).
 */
function order_is_completed(array $order): bool
{
    return compute_order_status($order) === 'Selesai';
}
