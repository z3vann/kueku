<?php
/**
 * API Ulasan & Rating Produk
 * GET    ?product_id=N  -> ringkasan rating + daftar ulasan (dengan galeri foto)
 * POST                  -> simpan / ubah ulasan pembeli (wajib login)
 * DELETE ?id=N          -> hapus ulasan milik sendiri (admin boleh semua)
 *
 * Rating dihitung dengan pendekatan "manusiawi":
 * - Rata-rata Bayesian: produk dengan sedikit ulasan tidak langsung sempurna.
 * - Pembelian terverifikasi diberi bobot lebih besar.
 * - Ulasan lama perlahan memudar (half-life 180 hari) karena rasa produk bisa berubah.
 * - Distribusi bintang dan jumlah ulasan tetap ditampilkan apa adanya.
 */

declare(strict_types=1);

require __DIR__ . '/../config/database.php';
require __DIR__ . '/../config/order_status.php';

$pdo = db();
$method = $_SERVER['REQUEST_METHOD'];

/* ---------- PENGATURAN ---------- */

const REVIEW_MAX_PHOTOS        = 3;
const REVIEW_PHOTO_PATTERN     = '#^img/reviews/uploads/[a-f0-9]{20}\.(jpg|png|webp)$#';
const RATING_PRIOR             = 4.2;  // keyakinan awal: kue rumahan umumnya enak
const RATING_PRIOR_WEIGHT      = 4.0;  // seberapa kuat keyakinan itu menahan skor
const RATING_VERIFIED_BOOST    = 1.3;  // pembeli terverifikasi lebih dipercaya
const RATING_HALF_LIFE_DAYS    = 180;  // usia saat bobot ulasan tinggal setengah
const RATING_FRESHNESS_FLOOR   = 0.45; // ulasan lama tetap dihitung, tidak hilang

/* ---------- HELPER RATING ---------- */

// Cek sekali saja apakah tabel galeri foto sudah dimigrasi.
function review_photos_table_exists(PDO $pdo): bool
{
    static $exists = null;
    if ($exists !== null) {
        return $exists;
    }
    try {
        $pdo->query('SELECT 1 FROM review_photos LIMIT 1')->fetchColumn();
        $exists = true;
    } catch (Throwable $e) {
        $exists = false;
    }
    return $exists;
}

// Rata-rata seluruh katalog dipakai sebagai titik awal (prior) Bayesian.
function global_review_average(PDO $pdo): float
{
    static $avg = null;
    if ($avg !== null) {
        return $avg;
    }
    try {
        $value = $pdo->query('SELECT AVG(rating) FROM reviews')->fetchColumn();
        $avg = $value !== null
            ? max(3.9, min(4.6, (float)$value))
            : RATING_PRIOR;
    } catch (Throwable $e) {
        $avg = RATING_PRIOR;
    }
    return $avg;
}

// Bobot satu ulasan: makin baru makin penuh, pembeli terverifikasi lebih kuat.
function review_weight(array $row, int $now): float
{
    $created = strtotime((string)($row['created_at'] ?? ''));
    $updated = strtotime((string)($row['updated_at'] ?? ''));
    $timestamp = max($created ?: 0, $updated ?: 0);
    $ageDays = $timestamp
        ? max(0.0, ($now - $timestamp) / 86400)
        : (float)RATING_HALF_LIFE_DAYS;

    $freshness = max(
        RATING_FRESHNESS_FLOOR,
        pow(0.5, $ageDays / RATING_HALF_LIFE_DAYS)
    );
    $verifiedBoost = ((int)($row['verified_purchase'] ?? 0) === 1)
        ? RATING_VERIFIED_BOOST
        : 1.0;

    return $freshness * $verifiedBoost;
}

// Ringkasan rating: skor tertimbang + angka mentah untuk transparansi.
function rating_summary(PDO $pdo, int $productId): array
{
    $stmt = $pdo->prepare(
        'SELECT rating, verified_purchase, created_at, updated_at
         FROM reviews WHERE product_id = ?'
    );
    $stmt->execute([$productId]);
    $rows = $stmt->fetchAll();

    $distribution = [5 => 0, 4 => 0, 3 => 0, 2 => 0, 1 => 0];
    $count = 0;
    $verifiedCount = 0;
    $rawSum = 0;
    $weightedSum = 0.0;
    $weightTotal = 0.0;
    $now = time();

    foreach ($rows as $row) {
        $rating = (int)$row['rating'];
        if ($rating < 1 || $rating > 5) {
            continue;
        }

        $weight = review_weight($row, $now);
        $count++;
        $rawSum += $rating;
        $weightedSum += $rating * $weight;
        $weightTotal += $weight;
        $distribution[$rating]++;

        if ((int)($row['verified_purchase'] ?? 0) === 1) {
            $verifiedCount++;
        }
    }

    if ($count === 0) {
        return [
            'avg'            => 0.0,
            'raw_avg'        => 0.0,
            'count'          => 0,
            'verified'       => 0,
            'with_photo'     => 0,
            'distribution'   => $distribution,
            'human_weighted' => true,
        ];
    }

    $prior = global_review_average($pdo);
    $avg = ($weightedSum + $prior * RATING_PRIOR_WEIGHT) / ($weightTotal + RATING_PRIOR_WEIGHT);

    return [
        'avg'            => round($avg, 1),
        'raw_avg'        => round($rawSum / $count, 1),
        'count'          => $count,
        'verified'       => $verifiedCount,
        'with_photo'     => count_reviews_with_photo($pdo, $productId),
        'distribution'   => $distribution,
        'human_weighted' => true,
    ];
}

function count_reviews_with_photo(PDO $pdo, int $productId): int
{
    try {
        if (review_photos_table_exists($pdo)) {
            $stmt = $pdo->prepare(
                'SELECT COUNT(DISTINCT r.id)
                 FROM reviews r
                 LEFT JOIN review_photos rp ON rp.review_id = r.id
                 WHERE r.product_id = ?
                   AND (rp.id IS NOT NULL OR (r.photo IS NOT NULL AND r.photo <> \'\'))'
            );
            $stmt->execute([$productId]);
            return (int)$stmt->fetchColumn();
        }

        $stmt = $pdo->prepare(
            'SELECT COUNT(*) FROM reviews
             WHERE product_id = ? AND photo IS NOT NULL AND photo <> \'\''
        );
        $stmt->execute([$productId]);
        return (int)$stmt->fetchColumn();
    } catch (Throwable $e) {
        return 0;
    }
}

// Simpan skor tertimbang + jumlah ulasan ke tabel products.
// Dipakai katalog, pengurutan rating, dan rekomendasi.
function recalc_product_rating(PDO $pdo, int $productId): array
{
    $summary = rating_summary($pdo, $productId);
    $pdo->prepare('UPDATE products SET rating = ?, reviews = ? WHERE id = ?')
        ->execute([$summary['avg'], $summary['count'], $productId]);
    return $summary;
}

/* ---------- HELPER GALERI FOTO ---------- */

function is_valid_review_photo(?string $path): bool
{
    return is_string($path) && preg_match(REVIEW_PHOTO_PATTERN, $path) === 1;
}

function fetch_review_photos_map(PDO $pdo, array $reviewIds): array
{
    $map = [];
    $ids = array_values(array_unique(array_filter(array_map('intval', $reviewIds))));
    if (!$ids || !review_photos_table_exists($pdo)) {
        return $map;
    }

    try {
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $stmt = $pdo->prepare(
            "SELECT review_id, photo FROM review_photos
             WHERE review_id IN ($placeholders)
             ORDER BY review_id, sort_order, id"
        );
        $stmt->execute($ids);
        foreach ($stmt->fetchAll() as $row) {
            $path = (string)$row['photo'];
            if (!is_valid_review_photo($path)) {
                continue;
            }
            $map[(int)$row['review_id']][] = $path;
        }
    } catch (Throwable $e) {
        return [];
    }

    return $map;
}

// Foto sebuah ulasan: galeri baru, atau kolom `photo` lama bila belum dimigrasi.
function review_photos_for(array $row, array $photoMap): array
{
    $reviewId = (int)($row['id'] ?? 0);
    $photos = $photoMap[$reviewId] ?? [];

    if (!$photos && !empty($row['photo']) && is_valid_review_photo((string)$row['photo'])) {
        $photos = [(string)$row['photo']];
    }

    return array_values(array_unique($photos));
}

function replace_review_photos(PDO $pdo, int $reviewId, array $photos): void
{
    if (!review_photos_table_exists($pdo)) {
        return;
    }

    $pdo->prepare('DELETE FROM review_photos WHERE review_id = ?')->execute([$reviewId]);
    if (!$photos) {
        return;
    }

    $stmt = $pdo->prepare(
        'INSERT INTO review_photos (review_id, photo, sort_order) VALUES (?, ?, ?)'
    );
    foreach (array_values($photos) as $index => $path) {
        $stmt->execute([$reviewId, $path, $index]);
    }
}

/* ---------- HELPER UMUM ---------- */

function review_payload(array $row, ?array $user, array $photos = []): array
{
    return [
        'id'                => (int)$row['id'],
        'user_name'         => $row['user_name'],
        'rating'            => (int)$row['rating'],
        'comment'           => $row['comment'] ?? '',
        'photo'             => $photos[0] ?? '',
        'photos'            => $photos,
        'verified_purchase' => (bool)(int)$row['verified_purchase'],
        'created_at'        => $row['created_at'],
        'is_mine'           => $user !== null && (int)($row['user_id'] ?? 0) === (int)$user['id'],
    ];
}

function fetch_product(PDO $pdo, int $productId): ?array
{
    $stmt = $pdo->prepare('SELECT id, name, producer_id FROM products WHERE id = ? LIMIT 1');
    $stmt->execute([$productId]);
    $product = $stmt->fetch();
    return $product ?: null;
}

/* ---------- HADIAH ULASAN ---------- */

function reward_payload(array $row): array
{
    return [
        'code'      => $row['code'],
        'type'      => $row['type'],
        'value'     => (int)$row['value'],
        'min_spend' => (int)$row['min_spend'],
        'label'     => $row['label'] ?? 'Voucher ulasan',
    ];
}

// Cari pesanan milik user yang sudah Selesai dan memuat produk ini.
function find_completed_order_for_product(PDO $pdo, int $userId, int $productId): ?array
{
    $stmt = $pdo->prepare(
        "SELECT o.id, o.order_date, o.status
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         WHERE o.user_id = ? AND oi.product_id = ? AND o.status <> 'Batal'
         ORDER BY o.order_date DESC, o.id DESC
         LIMIT 20"
    );
    $stmt->execute([$userId, $productId]);

    foreach ($stmt->fetchAll() as $order) {
        if (order_is_completed($order)) {
            return $order;
        }
    }
    return null;
}

function find_reward(PDO $pdo, int $userId, int $orderId): ?array
{
    $stmt = $pdo->prepare(
        'SELECT v.code, v.type, v.value, v.min_spend, v.label
         FROM review_rewards rr
         JOIN vouchers v ON v.code = rr.code
         WHERE rr.user_id = ? AND rr.order_id = ?
         LIMIT 1'
    );
    $stmt->execute([$userId, $orderId]);
    $row = $stmt->fetch();
    return $row ? reward_payload($row) : null;
}

// Terbitkan satu voucher per pesanan setelah ulasan pertama yang terverifikasi.
function issue_review_reward(PDO $pdo, int $userId, int $productId): ?array
{
    $order = find_completed_order_for_product($pdo, $userId, $productId);
    if (!$order) {
        return null;
    }

    $orderId = (int)$order['id'];
    $existing = find_reward($pdo, $userId, $orderId);
    if ($existing) {
        return $existing;
    }

    $code = 'ULAS' . strtoupper(bin2hex(random_bytes(3)));

    try {
        $pdo->beginTransaction();
        $pdo->prepare(
            "INSERT INTO vouchers (code, type, value, min_spend, label, is_active, owner_user_id)
             VALUES (?, 'percent', 10, 0, ?, 1, ?)"
        )->execute([$code, 'Voucher Ulasan 10%', $userId]);
        $pdo->prepare(
            'INSERT INTO review_rewards (user_id, order_id, product_id, code)
             VALUES (?, ?, ?, ?)'
        )->execute([$userId, $orderId, $productId, $code]);
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        // Kalah balapan dengan permintaan lain: ambil hadiah yang sudah tersimpan.
        return find_reward($pdo, $userId, $orderId);
    }

    return [
        'code'      => $code,
        'type'      => 'percent',
        'value'     => 10,
        'min_spend' => 0,
        'label'     => 'Voucher Ulasan 10%',
    ];
}

/* ---------- DAFTAR ULASAN ---------- */
if ($method === 'GET') {
    $productId = (int)($_GET['product_id'] ?? 0);
    if ($productId <= 0) {
        json_response(['ok' => false, 'error' => 'Parameter product_id tidak valid.'], 400);
    }

    $product = fetch_product($pdo, $productId);
    if (!$product) {
        json_response(['ok' => false, 'error' => 'Produk tidak ditemukan.'], 404);
    }

    $user = current_user();

    $stmt = $pdo->prepare(
        'SELECT id, product_id, user_id, user_name, rating, comment, photo, verified_purchase, created_at
         FROM reviews WHERE product_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT 50'
    );
    $stmt->execute([$productId]);
    $rows = $stmt->fetchAll();

    $photoMap = fetch_review_photos_map(
        $pdo,
        array_map(static fn(array $row): int => (int)$row['id'], $rows)
    );

    $payloads = [];
    $myReview = null;
    foreach ($rows as $row) {
        $payload = review_payload($row, $user, review_photos_for($row, $photoMap));
        $payloads[] = $payload;
        if ($payload['is_mine']) {
            $myReview = $payload;
        }
    }

    $canReview = true;
    $notice = null;
    if (!$user) {
        $canReview = false;
        $notice = 'Masuk sebagai pembeli untuk memberi rating dan ulasan.';
    } elseif ($user['role'] === 'producer'
        && $product['producer_id'] !== null
        && (int)$product['producer_id'] === (int)($user['producer_id'] ?? -1)) {
        $canReview = false;
        $notice = 'Produser tidak dapat menilai produk miliknya sendiri.';
    }

    json_response([
        'ok'         => true,
        'summary'    => rating_summary($pdo, $productId),
        'reviews'    => $payloads,
        'can_review' => $canReview,
        'my_review'  => $myReview,
        'notice'     => $notice,
    ]);
}

$user = require_login();

/* ---------- SIMPAN / UBAH ULASAN ---------- */
if ($method === 'POST') {
    $in = request_json();

    $productId = (int)($in['product_id'] ?? 0);
    $rating    = (int)($in['rating'] ?? 0);
    $comment   = trim((string)($in['comment'] ?? ''));

    // Terima galeri baru (`photos`) atau klien lama (`photo`) — tetap satu jalur.
    $photoInput = $in['photos'] ?? null;
    $photos = [];
    if (is_array($photoInput)) {
        foreach ($photoInput as $item) {
            if (is_string($item)) {
                $photos[] = trim($item);
            }
        }
    }
    $legacyPhoto = trim((string)($in['photo'] ?? ''));
    if (!$photos && $legacyPhoto !== '') {
        $photos[] = $legacyPhoto;
    }
    $photos = array_values(array_unique(array_filter($photos, static fn(string $path): bool => $path !== '')));

    if (count($photos) > REVIEW_MAX_PHOTOS) {
        json_response([
            'ok'    => false,
            'error' => 'Maksimal ' . REVIEW_MAX_PHOTOS . ' foto per ulasan.',
        ], 400);
    }
    foreach ($photos as $path) {
        if (!is_valid_review_photo($path)) {
            json_response([
                'ok'    => false,
                'error' => 'Foto ulasan tidak valid. Unggah ulang fotonya.',
            ], 400);
        }
    }

    if ($productId <= 0) {
        json_response(['ok' => false, 'error' => 'Produk tidak valid.'], 400);
    }
    if ($rating < 1 || $rating > 5) {
        json_response(['ok' => false, 'error' => 'Rating harus antara 1 sampai 5 bintang.'], 400);
    }

    $panjang = function_exists('mb_strlen') ? mb_strlen($comment) : strlen($comment);
    if ($panjang > 500) {
        json_response(['ok' => false, 'error' => 'Ulasan maksimal 500 karakter.'], 400);
    }

    $product = fetch_product($pdo, $productId);
    if (!$product) {
        json_response(['ok' => false, 'error' => 'Produk tidak ditemukan.'], 404);
    }

    if ($user['role'] === 'producer'
        && $product['producer_id'] !== null
        && (int)$product['producer_id'] === (int)($user['producer_id'] ?? -1)) {
        json_response(['ok' => false, 'error' => 'Produser tidak dapat menilai produk miliknya sendiri.'], 403);
    }

    // Penanda "pembelian terverifikasi": pesanan bukan Batal dan sudah lewat ambang Selesai.
    // (Status Selesai dihitung dari waktu, bukan kolom status di DB.)
    $stmt = $pdo->prepare(
        "SELECT 1 FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         WHERE o.user_id = ? AND oi.product_id = ? AND o.status <> 'Batal'
           AND o.order_date <= (NOW() - INTERVAL " . STATUS_SELESAI_AFTER . " SECOND)
         LIMIT 1"
    );
    $stmt->execute([(int)$user['id'], $productId]);
    $verified = $stmt->fetchColumn() ? 1 : 0;

    $stmt = $pdo->prepare('SELECT id, photo FROM reviews WHERE product_id = ? AND user_id = ? LIMIT 1');
    $stmt->execute([$productId, (int)$user['id']]);
    $existingReview = $stmt->fetch();
    $isUpdate = (bool)$existingReview;

    $oldPhotos = [];
    if ($isUpdate) {
        $oldMap = fetch_review_photos_map($pdo, [(int)$existingReview['id']]);
        $oldPhotos = review_photos_for($existingReview, $oldMap);
    }

    $photo = $photos[0] ?? '';

    try {
        $pdo->beginTransaction();

        $stmt = $pdo->prepare(
            'INSERT INTO reviews (product_id, user_id, user_name, rating, comment, photo, verified_purchase)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                rating = VALUES(rating),
                comment = VALUES(comment),
                photo = VALUES(photo),
                user_name = VALUES(user_name),
                verified_purchase = VALUES(verified_purchase),
                updated_at = CURRENT_TIMESTAMP'
        );
        $stmt->execute([$productId, (int)$user['id'], $user['name'], $rating, $comment ?: null, $photo ?: null, $verified]);

        $stmt = $pdo->prepare(
            'SELECT id, product_id, user_id, user_name, rating, comment, photo, verified_purchase, created_at
             FROM reviews WHERE product_id = ? AND user_id = ? LIMIT 1'
        );
        $stmt->execute([$productId, (int)$user['id']]);
        $saved = $stmt->fetch();

        replace_review_photos($pdo, (int)$saved['id'], $photos);

        $summary = recalc_product_rating($pdo, $productId);

        $pdo->commit();

        // Hapus file foto yang tidak lagi dipakai ulasan ini.
        foreach (array_diff($oldPhotos, $photos) as $removed) {
            if (is_valid_review_photo($removed)) {
                @unlink(__DIR__ . '/../' . $removed);
            }
        }
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(['ok' => false, 'error' => 'Gagal menyimpan ulasan: ' . $e->getMessage()], 500);
    }

    $reward = null;
    if (!$isUpdate && $verified) {
        try {
            $reward = issue_review_reward($pdo, (int)$user['id'], $productId);
        } catch (Throwable $e) {
            // Hadiah gagal diterbitkan tidak boleh membatalkan ulasan yang sudah tersimpan.
            $reward = null;
        }
    }

    json_response([
        'ok'      => true,
        'message' => $isUpdate ? 'Ulasan berhasil diperbarui. Terima kasih!' : 'Ulasan berhasil dikirim. Terima kasih!',
        'review'  => review_payload($saved, $user, $photos),
        'summary' => $summary,
        'reward'  => $reward,
    ], $isUpdate ? 200 : 201);
}

/* ---------- HAPUS ULASAN ---------- */
if ($method === 'DELETE') {
    $id = (int)($_GET['id'] ?? 0);
    if ($id <= 0) {
        json_response(['ok' => false, 'error' => 'ID ulasan tidak valid.'], 400);
    }

    $stmt = $pdo->prepare('SELECT * FROM reviews WHERE id = ? LIMIT 1');
    $stmt->execute([$id]);
    $review = $stmt->fetch();

    if (!$review) {
        json_response(['ok' => false, 'error' => 'Ulasan tidak ditemukan.'], 404);
    }

    $isOwner = (int)($review['user_id'] ?? 0) === (int)$user['id'];
    if (!$isOwner && $user['role'] !== 'admin') {
        json_response(['ok' => false, 'error' => 'Anda tidak punya akses menghapus ulasan ini.'], 403);
    }

    $productId = (int)$review['product_id'];
    $photoMap = fetch_review_photos_map($pdo, [$id]);
    $photos = review_photos_for($review, $photoMap);

    $pdo->prepare('DELETE FROM reviews WHERE id = ?')->execute([$id]);

    foreach ($photos as $path) {
        if (is_valid_review_photo($path)) {
            @unlink(__DIR__ . '/../' . $path);
        }
    }

    $summary = recalc_product_rating($pdo, $productId);

    json_response(['ok' => true, 'message' => 'Ulasan dihapus.', 'summary' => $summary]);
}

json_response(['ok' => false, 'error' => 'Metode tidak diizinkan.'], 405);
