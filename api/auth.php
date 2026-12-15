<?php
/**
 * API Autentikasi: login, register, logout, session
 * Terhubung ke tabel `users` (dan `producers` jika role=producer)
 */

declare(strict_types=1);

require __DIR__ . '/../config/database.php';

$action = $_GET['action'] ?? 'session';
$method = $_SERVER['REQUEST_METHOD'];

/* ---------- SESSION (GET) ---------- */
if ($method === 'GET' && $action === 'session') {
    $user = current_user();
    json_response(['ok' => true, 'user' => $user]);
}

/* ---------- LOGOUT ---------- */
if ($method === 'POST' && $action === 'logout') {
    $_SESSION = [];
    session_destroy();
    json_response(['ok' => true, 'message' => 'Berhasil logout']);
}

/* ---------- LOGIN ---------- */
if ($method === 'POST' && $action === 'login') {
    $in = request_json();
    $email = trim((string)($in['email'] ?? ''));
    $password = (string)($in['password'] ?? '');

    if ($email === '' || $password === '') {
        json_response(['ok' => false, 'error' => 'Email dan password wajib diisi.'], 400);
    }

    $stmt = db()->prepare('SELECT u.*, p.name AS producer_name FROM users u LEFT JOIN producers p ON p.id = u.producer_id WHERE u.email = ? LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    // password_verify untuk hash bcrypt, fallback untuk data lama (plain text)
    if (!$user || !(password_verify($password, $user['password']) || $user['password'] === $password)) {
        json_response(['ok' => false, 'error' => 'Email atau password salah. Silakan coba lagi.'], 401);
    }

    $safe = [
        'id'            => (int)$user['id'],
        'name'          => $user['name'],
        'email'         => $user['email'],
        'role'          => $user['role'],
        'producer_id'   => $user['producer_id'] !== null ? (int)$user['producer_id'] : null,
        'producer_name' => $user['producer_name'],
    ];
    $_SESSION['user'] = $safe;

    json_response(['ok' => true, 'user' => $safe, 'message' => 'Selamat datang, ' . $safe['name'] . '!']);
}

/* ---------- REGISTER ---------- */
if ($method === 'POST' && $action === 'register') {
    $in = request_json();
    $name = trim((string)($in['name'] ?? ''));
    $email = trim((string)($in['email'] ?? ''));
    $password = (string)($in['password'] ?? '');
    $role = in_array($in['role'] ?? '', ['buyer', 'producer'], true) ? $in['role'] : '';
    $producerName = trim((string)($in['producer_name'] ?? ''));

    if ($name === '' || $email === '' || $password === '' || $role === '') {
        json_response(['ok' => false, 'error' => 'Semua field wajib diisi.'], 400);
    }
    if (strlen($password) < 6) {
        json_response(['ok' => false, 'error' => 'Password minimal 6 karakter.'], 400);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_response(['ok' => false, 'error' => 'Format email tidak valid.'], 400);
    }

    $pdo = db();

    $stmt = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    if ($stmt->fetch()) {
        json_response(['ok' => false, 'error' => 'Email sudah terdaftar. Silakan gunakan email lain.'], 409);
    }

    $producerId = null;
    $producerDisplay = null;

    try {
        $pdo->beginTransaction();

        if ($role === 'producer') {
            $producerDisplay = $producerName !== '' ? $producerName : $name;

            $stmt = $pdo->prepare('SELECT id FROM producers WHERE name = ? LIMIT 1');
            $stmt->execute([$producerDisplay]);
            $existing = $stmt->fetch();

            if ($existing) {
                $producerId = (int)$existing['id'];
            } else {
                $stmt = $pdo->prepare('INSERT INTO producers (name, specialty, location, image, rating, product_count, since) VALUES (?, ?, ?, ?, ?, ?, ?)');
                $stmt->execute([$producerDisplay, 'Produser Baru', 'Indonesia', 'img/producers/default.svg', 0, 0, (int)date('Y')]);
                $producerId = (int)$pdo->lastInsertId();
            }
        }

        $hash = password_hash($password, PASSWORD_BCRYPT);
        $stmt = $pdo->prepare('INSERT INTO users (name, email, password, role, producer_id) VALUES (?, ?, ?, ?, ?)');
        $stmt->execute([$name, $email, $hash, $role, $producerId]);

        $userId = (int)$pdo->lastInsertId();
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(['ok' => false, 'error' => 'Gagal mendaftar: ' . $e->getMessage()], 500);
    }

    $safe = [
        'id'            => $userId,
        'name'          => $name,
        'email'         => $email,
        'role'          => $role,
        'producer_id'   => $producerId,
        'producer_name' => $producerDisplay,
    ];
    $_SESSION['user'] = $safe;

    json_response(['ok' => true, 'user' => $safe, 'message' => 'Akun berhasil dibuat! Selamat datang, ' . $name . '!'], 201);
}

json_response(['ok' => false, 'error' => 'Aksi tidak dikenal.'], 400);
