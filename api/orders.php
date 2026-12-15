<?php
/**
 * API Pesanan
 * POST → buat pesanan (checkout): validasi stok + voucher, simpan orders & order_items,
 *        kurangi stok, tambah sold.
 * GET  → riwayat pesanan (milik sendiri; admin melihat semua).
 *        Status dikembangkan otomatis: Diproses → Dikirim (30 dtk) → Selesai (70 dtk).
 */

declare(strict_types=1);

require __DIR__ . '/../config/database.php';
require __DIR__ . '/../config/order_status.php';

$method = $_SERVER['REQUEST_METHOD'];
$user   = require_login();
$pdo    = db();

/* ---------- BUAT PESANAN ---------- */
if ($method === 'POST') {
    $in     = request_json();
    $items  = is_array($in['items'] ?? null) ? $in['items'] : [];
    $voucherCode = strtoupper(trim((string)($in['voucher_code'] ?? '')));
    $paymentMethod = trim((string)($in['payment_method'] ?? ''));

    // Alamat pengiriman
    $recipientName = trim((string)($in['recipient_name'] ?? ''));
    $phone         = trim((string)($in['phone'] ?? ''));
    $address       = trim((string)($in['address'] ?? ''));
    $city          = trim((string)($in['city'] ?? ''));
    $addressNote   = trim((string)($in['address_note'] ?? ''));

    if (!$items) {
        json_response(['ok' => false, 'error' => 'Keranjang masih kosong!'], 400);
    }
    if ($paymentMethod === '') {
        json_response(['ok' => false, 'error' => 'Metode pembayaran belum dipilih.'], 400);
    }
    if ($recipientName === '' || $phone === '' || $address === '' || $city === '') {
        json_response([
            'ok'    => false,
            'error' => 'Alamat pengiriman belum lengkap. Isi nama penerima, nomor HP, alamat, dan kecamatan/kota.'
        ], 400);
    }

    try {
        $pdo->beginTransaction();

        // Gabungkan baris duplikat dulu (produk yang sama bisa terkirim
        // dua kali), lalu validasi stok sekali per produk. Tanpa ini,
        // dua baris "qty 5" lolos cek stok 6 dan stok jadi minus.
        $qtyByProduct = [];
        foreach ($items as $item) {
            $pid = (int)($item['id'] ?? 0);
            $qty = max(1, (int)($item['quantity'] ?? 1));
            if ($pid <= 0) {
                continue;
            }
            $qtyByProduct[$pid] = ($qtyByProduct[$pid] ?? 0) + $qty;
        }

        if (!$qtyByProduct) {
            $pdo->rollBack();
            json_response(['ok' => false, 'error' => 'Item pesanan tidak valid.'], 400);
        }

        // Kunci produk berurutan id supaya transaksi bersamaan tidak deadlock.
        ksort($qtyByProduct, SORT_NUMERIC);

        // Ambil data produk terbaru + cek stok
        $validated = [];
        $subtotal  = 0;
        $totalItems = 0;

        foreach ($qtyByProduct as $pid => $qty) {
            // FOR UPDATE mengunci baris produk selama transaksi supaya dua
            // checkout bersamaan tidak bisa sama-sama lolos cek stok.
            $stmt = $pdo->prepare(
                'SELECT p.*, pr.name AS producer_name
                 FROM products p
                 LEFT JOIN producers pr ON pr.id = p.producer_id
                 WHERE p.id = ? LIMIT 1 FOR UPDATE'
            );
            $stmt->execute([$pid]);
            $product = $stmt->fetch();

            if (!$product) {
                $pdo->rollBack();
                json_response(['ok' => false, 'error' => 'Produk #' . $pid . ' tidak ditemukan.'], 404);
            }
            if ((int)$product['stock'] < $qty) {
                $pdo->rollBack();
                json_response(['ok' => false, 'error' => 'Stok ' . $product['name'] . ' tinggal ' . $product['stock'] . '.'], 400);
            }

            $lineSubtotal = (int)$product['price'] * $qty;
            $subtotal += $lineSubtotal;
            $totalItems += $qty;

            // Kunci pengelompokan per penjual. Produk tanpa producer_id
            // tetap punya kelompok sendiri supaya tidak tercampur.
            $producerKey = $product['producer_id'] !== null
                ? 'p' . (int)$product['producer_id']
                : 'none';

            $validated[] = [
                'product'      => $product,
                'quantity'     => $qty,
                'subtotal'     => $lineSubtotal,
                'producer_key' => $producerKey,
                'seller_name'  => $product['producer_name'] ?: 'Toko KueKu',
            ];
        }

        if (!$validated) {
            $pdo->rollBack();
            json_response(['ok' => false, 'error' => 'Item pesanan tidak valid.'], 400);
        }

        // Kelompokkan item per penjual. Setiap penjual mendapat order sendiri,
        // tetapi pembeli tetap membayar sekali di checkout.
        $groups = [];
        foreach ($validated as $row) {
            $key = $row['producer_key'];
            if (!isset($groups[$key])) {
                $groups[$key] = [
                    'producer_id' => $row['product']['producer_id'] !== null ? (int)$row['product']['producer_id'] : null,
                    'seller_name' => $row['seller_name'],
                    'items'       => [],
                    'subtotal'    => 0,
                    'total_items' => 0,
                ];
            }
            $groups[$key]['items'][] = $row;
            $groups[$key]['subtotal'] += $row['subtotal'];
            $groups[$key]['total_items'] += $row['quantity'];
        }

        $discountTotal = 0;
        $shippingVoucher = false;

        // Validasi voucher dari database (voucher umum atau milik pembeli ini)
        $voucherRow = null;
        if ($voucherCode !== '') {
            $stmt = $pdo->prepare(
                'SELECT * FROM vouchers
                 WHERE code = ? AND is_active = 1
                   AND (owner_user_id IS NULL OR owner_user_id = ?)
                 LIMIT 1'
            );
            $stmt->execute([$voucherCode, (int)$user['id']]);
            $voucherRow = $stmt->fetch();

            if (!$voucherRow) {
                $pdo->rollBack();
                json_response(['ok' => false, 'error' => 'Voucher "' . $voucherCode . '" tidak ditemukan.'], 400);
            }
            if ($subtotal < (int)$voucherRow['min_spend']) {
                $pdo->rollBack();
                json_response(['ok' => false, 'error' => 'Voucher ini minimal belanja Rp' . number_format((int)$voucherRow['min_spend'], 0, ',', '.') . '.'], 400);
            }

            if ($voucherRow['type'] === 'percent') {
                $discountTotal = min((int)round($subtotal * (int)$voucherRow['value'] / 100), $subtotal);
            } elseif ($voucherRow['type'] === 'flat') {
                $discountTotal = min((int)$voucherRow['value'], $subtotal);
            } elseif ($voucherRow['type'] === 'shipping') {
                $shippingVoucher = true;
            }
        }

        // Ongkir dihitung per penjual: gratis bila total item toko >= 3.
        $groupCount = count($groups);
        $groupIndex = 0;
        $remainingDiscount = $discountTotal;

        foreach ($groups as &$group) {
            $groupIndex++;
            $group['shipping'] = $shippingVoucher
                ? 0
                : ($group['total_items'] >= 3 ? 0 : 10000);

            if ($discountTotal > 0) {
                if ($groupIndex === $groupCount) {
                    $group['discount'] = min($remainingDiscount, $group['subtotal']);
                } else {
                    $group['discount'] = min(
                        (int)floor($discountTotal * $group['subtotal'] / max(1, $subtotal)),
                        $group['subtotal']
                    );
                    $remainingDiscount -= $group['discount'];
                }
            } else {
                $group['discount'] = 0;
            }
        }
        unset($group);

        // Rapikan sisa pembulatan agar jumlah diskon semua order = diskon checkout.
        $allocatedDiscount = 0;
        foreach ($groups as $group) {
            $allocatedDiscount += $group['discount'];
        }
        $discountDelta = $discountTotal - $allocatedDiscount;
        foreach ($groups as &$group) {
            if ($discountDelta === 0) {
                break;
            }
            $room = $discountDelta > 0
                ? $group['subtotal'] - $group['discount']
                : $group['discount'];
            $move = $discountDelta > 0
                ? min($discountDelta, $room)
                : max($discountDelta, -$room);
            $group['discount'] += $move;
            $discountDelta -= $move;
        }
        unset($group);

        foreach ($groups as &$group) {
            $group['total'] = max(0, $group['subtotal'] - $group['discount']) + $group['shipping'];
        }
        unset($group);

        $orderStmt = $pdo->prepare(
            'INSERT INTO orders (order_code, user_id, subtotal, discount, shipping, total, total_items, voucher_code, payment_method,
                                 recipient_name, phone, address, city, address_note, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $itemStmt = $pdo->prepare(
            'INSERT INTO order_items (order_id, product_id, product_name, price, quantity, subtotal)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        $stockStmt = $pdo->prepare('UPDATE products SET stock = stock - ?, sold = sold + ? WHERE id = ?');

        $savedOrders = [];
        $shippingTotal = 0;

        foreach ($groups as $group) {
            $orderCode = 'KueKu-' . strtoupper(bin2hex(random_bytes(4))) . '-' . random_int(100, 999);

            $orderStmt->execute([
                $orderCode,
                $user['id'],
                $group['subtotal'],
                $group['discount'],
                $group['shipping'],
                $group['total'],
                $group['total_items'],
                $voucherRow ? $voucherCode : null,
                $paymentMethod,
                $recipientName,
                $phone,
                $address,
                $city,
                $addressNote !== '' ? $addressNote : null,
                'Diproses',
            ]);
            $orderId = (int)$pdo->lastInsertId();

            $savedItems = [];
            foreach ($group['items'] as $row) {
                $p = $row['product'];
                $itemStmt->execute([$orderId, (int)$p['id'], $p['name'], (int)$p['price'], $row['quantity'], $row['subtotal']]);
                $stockStmt->execute([$row['quantity'], $row['quantity'], (int)$p['id']]);

                $savedItems[] = [
                    'id'       => (int)$p['id'],
                    'name'     => $p['name'],
                    'price'    => (int)$p['price'],
                    'quantity' => $row['quantity'],
                    'subtotal' => $row['subtotal'],
                ];
            }

            $shippingTotal += $group['shipping'];

            $savedOrders[] = [
                'id'             => $orderId,
                'order_code'     => $orderCode,
                'producer_id'    => $group['producer_id'],
                'seller_name'    => $group['seller_name'],
                'subtotal'       => $group['subtotal'],
                'discount'       => $group['discount'],
                'shipping'       => $group['shipping'],
                'total'          => $group['total'],
                'total_items'    => $group['total_items'],
                'voucher_code'   => $voucherRow ? $voucherCode : null,
                'payment_method' => $paymentMethod,
                'recipient_name' => $recipientName,
                'phone'          => $phone,
                'address'        => $address,
                'city'           => $city,
                'address_note'   => $addressNote !== '' ? $addressNote : null,
                'status'         => 'Diproses',
                'items'          => $savedItems,
            ];
        }

        $pdo->commit();

        $summary = [
            'subtotal'      => $subtotal,
            'discount'      => $discountTotal,
            'shipping'      => $shippingTotal,
            'total'         => max(0, $subtotal - $discountTotal) + $shippingTotal,
            'total_items'   => $totalItems,
            'seller_count'  => count($savedOrders),
            'voucher_code'  => $voucherRow ? $voucherCode : null,
        ];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        json_response(['ok' => false, 'error' => 'Gagal menyimpan pesanan: ' . $e->getMessage()], 500);
    }

    json_response([
        'ok'      => true,
        'order'   => $savedOrders[0],
        'orders'  => $savedOrders,
        'summary' => $summary,
        'message' => count($savedOrders) > 1
            ? 'Pembayaran berhasil! Pesanan dipecah ke ' . count($savedOrders) . ' penjual.'
            : 'Pembayaran berhasil! Pesanan sedang diproses.',
    ], 201);
}

/* ---------- RIWAYAT / PESANAN MASUK ---------- */
if ($method === 'GET') {
    $scope = (string)($_GET['scope'] ?? 'mine');

    // Penjual: pesanan yang memuat produk miliknya
    if ($user['role'] === 'producer' && $scope === 'sales' && !empty($user['producer_id'])) {
        $stmt = $pdo->prepare(
            'SELECT DISTINCT o.*, u.name AS customer
             FROM orders o
             JOIN order_items oi ON oi.order_id = o.id
             JOIN products p ON p.id = oi.product_id
             LEFT JOIN users u ON u.id = o.user_id
             WHERE p.producer_id = ?
             ORDER BY o.order_date DESC, o.id DESC'
        );
        $stmt->execute([(int)$user['producer_id']]);
        $orders = $stmt->fetchAll();
    } elseif ($user['role'] === 'admin') {
        $stmt = $pdo->query(
            'SELECT o.*, u.name AS customer
             FROM orders o
             LEFT JOIN users u ON u.id = o.user_id
             ORDER BY o.order_date DESC, o.id DESC'
        );
        $orders = $stmt->fetchAll();
    } else {
        $stmt = $pdo->prepare('SELECT o.*, ? AS customer FROM orders o WHERE o.user_id = ? ORDER BY o.order_date DESC, o.id DESC');
        $stmt->execute([$user['name'], $user['id']]);
        $orders = $stmt->fetchAll();
    }

    // Ambil item tiap pesanan. Penjual hanya melihat item miliknya;
    // produk dari produsen lain tidak ikut ditampilkan di pesanan masuk.
    $onlyOwnProducer = ($user['role'] === 'producer' && $scope === 'sales' && !empty($user['producer_id']));
    $itemStmt = $onlyOwnProducer
        ? $pdo->prepare(
            'SELECT oi.*, p.image, pr.name AS seller_name
             FROM order_items oi
             JOIN products p ON p.id = oi.product_id
             LEFT JOIN producers pr ON pr.id = p.producer_id
             WHERE oi.order_id = ? AND p.producer_id = ?'
        )
        : $pdo->prepare(
            'SELECT oi.*, p.image, pr.name AS seller_name
             FROM order_items oi
             LEFT JOIN products p ON p.id = oi.product_id
             LEFT JOIN producers pr ON pr.id = p.producer_id
             WHERE oi.order_id = ?'
        );

    // Data ulasan & hadiah milik pengguna ini (untuk CTA rating di riwayat)
    $reviewedProducts = [];
    $rewardMap = [];
    if (!$onlyOwnProducer) {
        $stmt = $pdo->prepare('SELECT DISTINCT product_id FROM reviews WHERE user_id = ? AND product_id IS NOT NULL');
        $stmt->execute([(int)$user['id']]);
        foreach ($stmt->fetchAll() as $r) {
            $reviewedProducts[(int)$r['product_id']] = true;
        }

        try {
            $stmt = $pdo->prepare(
                'SELECT rr.order_id, v.code, v.type, v.value, v.min_spend, v.label
                 FROM review_rewards rr
                 JOIN vouchers v ON v.code = rr.code
                 WHERE rr.user_id = ?'
            );
            $stmt->execute([(int)$user['id']]);
            foreach ($stmt->fetchAll() as $r) {
                $rewardMap[(int)$r['order_id']] = [
                    'code'      => $r['code'],
                    'type'      => $r['type'],
                    'value'     => (int)$r['value'],
                    'min_spend' => (int)$r['min_spend'],
                    'label'     => $r['label'],
                ];
            }
        } catch (Throwable $e) {
            // Tabel hadiah belum dimigrasi: riwayat tetap tampil tanpa info voucher.
            $rewardMap = [];
        }
    }

    $result = [];
    $allItemIds = [];
    foreach ($orders as $order) {
        if ($onlyOwnProducer) {
            $itemStmt->execute([(int)$order['id'], (int)$user['producer_id']]);
        } else {
            $itemStmt->execute([(int)$order['id']]);
        }
        $items = $itemStmt->fetchAll();

        $sellerTotal = null;
        if ($onlyOwnProducer) {
            $sellerTotal = array_reduce($items, static fn(int $sum, array $i): int => $sum + (int)$i['subtotal'], 0);
        }

        $mappedItems = array_map(static function (array $i) use (&$allItemIds, $reviewedProducts): array {
            $allItemIds[] = (int)$i['id'];
            return [
                'order_item_id' => (int)$i['id'],
                'id'            => (int)$i['product_id'],
                'name'          => $i['product_name'],
                'price'         => (int)$i['price'],
                'quantity'      => (int)$i['quantity'],
                'subtotal'      => (int)$i['subtotal'],
                'image'         => $i['image'] ?? 'img/products/kue-lapis.svg',
                'seller_name'   => $i['seller_name'] ?? '',
                'reviewed'      => !empty($reviewedProducts[(int)$i['product_id']]),
            ];
        }, $items);

        $sellerNames = [];
        foreach ($mappedItems as $mappedItem) {
            if ($mappedItem['seller_name'] !== '') {
                $sellerNames[$mappedItem['seller_name']] = true;
            }
        }

        $statusNow = compute_order_status($order);
        $eta = order_eta($order);

        $reviewInfo = null;
        if (!$onlyOwnProducer && (int)($order['user_id'] ?? 0) === (int)$user['id']) {
            $pending = [];
            foreach ($mappedItems as $it) {
                if ($it['id'] > 0 && empty($it['reviewed'])) {
                    $pending[] = [
                        'id'    => $it['id'],
                        'name'  => $it['name'],
                        'image' => $it['image'],
                    ];
                }
            }
            $reviewInfo = [
                'pending_items' => $statusNow === 'Selesai' ? $pending : [],
                'reward'        => $rewardMap[(int)$order['id']] ?? null,
            ];
        }

        $result[] = [
            'id'             => (int)$order['id'],
            'order_code'     => $order['order_code'],
            'customer'       => $order['customer'],
            'seller_name'    => implode(', ', array_keys($sellerNames)),
            'seller_count'   => count($sellerNames),
            'subtotal'       => (int)$order['subtotal'],
            'discount'       => (int)$order['discount'],
            'shipping'       => (int)$order['shipping'],
            'total'          => (int)$order['total'],
            'seller_total'   => $sellerTotal,
            'total_items'    => (int)$order['total_items'],
            'voucher_code'   => $order['voucher_code'],
            'payment_method' => $order['payment_method'],
            'recipient_name' => $order['recipient_name'],
            'phone'          => $order['phone'],
            'address'        => $order['address'],
            'city'           => $order['city'],
            'address_note'   => $order['address_note'],
            'status'         => $statusNow,
            'eta'            => $eta,
            'review'         => $reviewInfo,
            'order_date'     => $order['order_date'],
            'items'          => $mappedItems,
        ];
    }

    // Lampirkan status pengembalian pada tiap item pesanan
    if ($allItemIds) {
        $placeholders = implode(',', array_fill(0, count($allItemIds), '?'));
        $stmt = $pdo->prepare("SELECT * FROM refund_requests WHERE order_item_id IN ($placeholders)");
        $stmt->execute($allItemIds);

        $refundMap = [];
        foreach ($stmt->fetchAll() as $refund) {
            $refundMap[(int)$refund['order_item_id']] = [
                'id'           => (int)$refund['id'],
                'category'     => $refund['category'] ?? 'Lainnya',
                'reason'       => $refund['reason'],
                'status'       => $refund['status'],
                'seller_note'  => $refund['seller_note'] ?? '',
                'requested_at' => $refund['requested_at'],
                'reviewed_at'  => $refund['reviewed_at'],
            ];
        }

        foreach ($result as &$orderRow) {
            foreach ($orderRow['items'] as &$itemRow) {
                $itemRow['refund'] = $refundMap[$itemRow['order_item_id']] ?? null;
            }
            unset($itemRow);
        }
        unset($orderRow);
    }

    json_response(['ok' => true, 'orders' => $result]);
}

json_response(['ok' => false, 'error' => 'Metode tidak diizinkan.'], 405);
