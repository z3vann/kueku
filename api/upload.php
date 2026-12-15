<?php
/**
 * API Upload Foto Produk
 * POST multipart/form-data: field `photo`
 * Khusus penjual/admin yang sudah login. Menyimpan gambar ke img/products/uploads/
 * dan mengembalikan path relatif untuk dipakai di api/products.php.
 */

declare(strict_types=1);

require __DIR__ . '/../config/database.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['ok' => false, 'error' => 'Metode tidak diizinkan.'], 405);
}

$context = trim((string)($_POST['context'] ?? 'product'));
if (!in_array($context, ['product', 'review'], true)) {
    json_response(['ok' => false, 'error' => 'Jenis unggahan tidak valid.'], 400);
}

$user = require_login();
$isReview = $context === 'review';
$label = $isReview ? 'Foto ulasan' : 'Foto produk';

if (!$isReview && !in_array($user['role'], ['producer', 'admin'], true)) {
    json_response(['ok' => false, 'error' => 'Hanya penjual yang dapat mengunggah foto produk.'], 403);
}

if (!isset($_FILES['photo'])) {
    json_response(['ok' => false, 'error' => $label . ' belum dipilih.'], 400);
}

$file = $_FILES['photo'];

if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    $messages = [
        UPLOAD_ERR_INI_SIZE   => 'Ukuran foto melebihi batas server.',
        UPLOAD_ERR_FORM_SIZE  => 'Ukuran foto terlalu besar.',
        UPLOAD_ERR_PARTIAL    => 'Foto gagal terunggah, coba lagi.',
        UPLOAD_ERR_NO_FILE    => $label . ' belum dipilih.',
        UPLOAD_ERR_NO_TMP_DIR => 'Folder sementara server tidak tersedia.',
        UPLOAD_ERR_CANT_WRITE => 'Server tidak dapat menulis file.',
        UPLOAD_ERR_EXTENSION  => 'Unggahan dihentikan oleh server.',
    ];
    $message = $messages[$file['error']] ?? 'Foto gagal diunggah.';
    json_response(['ok' => false, 'error' => $message], 400);
}

const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB

if (($file['size'] ?? 0) <= 0 || $file['size'] > MAX_PHOTO_BYTES) {
    json_response(['ok' => false, 'error' => 'Ukuran foto maksimal 2 MB.'], 400);
}

if (!is_uploaded_file((string)$file['tmp_name'])) {
    json_response(['ok' => false, 'error' => 'File tidak valid.'], 400);
}

/* ---------- VALIDASI TIPE FILE ---------- */

$allowed = [
    'image/jpeg' => 'jpg',
    'image/png'  => 'png',
    'image/webp' => 'webp',
];

$mime = '';
if (class_exists('finfo')) {
    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string)$finfo->file((string)$file['tmp_name']);
} else {
    $info = @getimagesize((string)$file['tmp_name']);
    $mime = is_array($info) ? (string)($info['mime'] ?? '') : '';
}

if (!isset($allowed[$mime])) {
    json_response(['ok' => false, 'error' => 'Format foto harus JPG, PNG, atau WebP.'], 400);
}

/* ---------- SIMPAN FILE ---------- */

$uploadDir = __DIR__ . '/../img/' . ($isReview ? 'reviews' : 'products') . '/uploads';
if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
    json_response(['ok' => false, 'error' => 'Folder upload tidak dapat dibuat.'], 500);
}

// Cegah eksekusi skrip bila ada file berbahaya di folder upload.
$htaccess = $uploadDir . '/.htaccess';
if (!file_exists($htaccess)) {
    @file_put_contents(
        $htaccess,
        "Options -Indexes\n" .
        "<FilesMatch \"\\.(php|phtml|php3|php4|php5|phar|pl|py|cgi|sh)$\">\n" .
        "    Require all denied\n" .
        "</FilesMatch>\n"
    );
}

$filename = bin2hex(random_bytes(10)) . '.' . $allowed[$mime];
$destination = $uploadDir . '/' . $filename;

if (!move_uploaded_file((string)$file['tmp_name'], $destination)) {
    json_response(['ok' => false, 'error' => 'Gagal menyimpan ' . strtolower($label) . '.'], 500);
}

json_response([
    'ok'      => true,
    'path'    => 'img/' . ($isReview ? 'reviews' : 'products') . '/uploads/' . $filename,
    'message' => $label . ' berhasil diunggah.',
], 201);
