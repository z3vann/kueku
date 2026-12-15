/* ============================================================
   KueKu - checkout.js | Voucher, metode pembayaran, checkout, konfirmasi & riwayat pesanan
   ============================================================ */

// ---------- VOUCHER (diisi dari tabel `vouchers` via API) ----------
const VOUCHERS = {};
let appliedVoucher = null;

// ---------- PAYMENT STATE ----------
let selectedPaymentMethod = 'bca';
let currentOrder = null;
let registerRole = null;

const PAYMENT_INSTRUCTIONS = {
    bca: {
        bank: 'Bank Central Asia (BCA)',
        icon: 'fas fa-university',
        account: '1234 5678 9012',
        name: 'KueKu Marketplace',
        steps: [
            'Buka aplikasi BCA Mobile atau Internet Banking',
            'Pilih menu Transfer > Virtual Account',
            'Masukkan nomor VA: <strong>{{VA}}</strong>',
            'Masukkan jumlah yang harus dibayarkan',
            'Konfirmasi dan selesaikan transfer'
        ]
    },
    mandiri: {
        bank: 'Bank Mandiri',
        icon: 'fas fa-university',
        account: '9876 5432 1098',
        name: 'KueKu Marketplace',
        steps: [
            'Buka aplikasi Mandiri Online atau Internet Banking',
            'Pilih menu Bayar > Transfer',
            'Masukkan nomor Virtual Account: <strong>{{VA}}</strong>',
            'Masukkan jumlah yang harus dibayarkan',
            'Konfirmasi dan selesaikan transfer'
        ]
    },
    bri: {
        bank: 'Bank Rakyat Indonesia (BRI)',
        icon: 'fas fa-university',
        account: '5555 6666 7777',
        name: 'KueKu Marketplace',
        steps: [
            'Buka aplikasi BRImo atau Internet Banking',
            'Pilih menu Transfer',
            'Masukkan nomor Virtual Account: <strong>{{VA}}</strong>',
            'Masukkan jumlah yang harus dibayarkan',
            'Konfirmasi dan selesaikan transfer'
        ]
    },
    bni: {
        bank: 'Bank Negara Indonesia (BNI)',
        icon: 'fas fa-university',
        account: '3333 4444 5555',
        name: 'KueKu Marketplace',
        steps: [
            'Buka aplikasi BNI Mobile Banking atau Internet Banking',
            'Pilih menu Transfer',
            'Masukkan nomor Virtual Account: <strong>{{VA}}</strong>',
            'Masukkan jumlah yang harus dibayarkan',
            'Konfirmasi dan selesaikan transfer'
        ]
    },
    gopay: {
        bank: 'GoPay (Gojek)',
        icon: 'fab fa-google-pay',
        account: '0812-3456-7890',
        name: 'KueKu Marketplace',
        steps: [
            'Buka aplikasi Gojek',
            'Pilih menu Bayar',
            'Pilih metode "Transfer Bank" atau langsung bayar',
            'Masukkan nomor tujuan: <strong>0812-3456-7890</strong>',
            'Masukkan jumlah dan konfirmasi pembayaran'
        ]
    },
    ovo: {
        bank: 'OVO',
        icon: 'fas fa-mobile-alt',
        account: '0812-3456-7890',
        name: 'KueKu Marketplace',
        steps: [
            'Buka aplikasi OVO',
            'Pilih menu Transfer',
            'Masukkan nomor tujuan: <strong>0812-3456-7890</strong>',
            'Masukkan jumlah yang harus dibayarkan',
            'Masukkan security code dan konfirmasi'
        ]
    },
    dana: {
        bank: 'Dana',
        icon: 'fas fa-wallet',
        account: '0812-3456-7890',
        name: 'KueKu Marketplace',
        steps: [
            'Buka aplikasi Dana',
            'Pilih menu Kirim',
            'Masukkan nomor tujuan: <strong>0812-3456-7890</strong>',
            'Masukkan jumlah yang harus dibayarkan',
            'Konfirmasi dan masukkan PIN'
        ]
    },
    qris: {
        bank: 'QRIS',
        icon: 'fas fa-qrcode',
        account: '-',
        name: 'KueKu Marketplace',
        steps: [
            'Buka aplikasi e-wallet atau mobile banking Anda',
            'Pilih menu Scan QR / QRIS',
            'Scan QR code yang tertera di bawah ini',
            'Masukkan jumlah yang harus dibayarkan',
            'Konfirmasi pembayaran'
        ]
    },
    cod: {
        bank: 'Bayar di Tempat (COD)',
        icon: 'fas fa-money-bill-wave',
        account: '-',
        name: 'KueKu Marketplace',
        steps: [
            'Pesanan Anda akan disiapkan oleh produser',
            'Kurir akan menghubungi Anda untuk jadwal pengiriman',
            'Siapkan uang tunai sesuai total pembayaran',
            'Bayar saat menerima pesanan',
            'Pastikan pesanan dalam kondisi baik sebelum membayar'
        ]
    }
};

// ---------- ALAMAT PENGIRIMAN ----------
const ADDRESS_STORAGE_KEY = 'kuekuShippingAddress';

const getAddressFormValues = () => ({
    recipient_name: (document.getElementById('shipName')?.value || '').trim(),
    phone: (document.getElementById('shipPhone')?.value || '').trim(),
    address: (document.getElementById('shipAddress')?.value || '').trim(),
    city: (document.getElementById('shipCity')?.value || '').trim(),
    address_note: (document.getElementById('shipNote')?.value || '').trim()
});

const prefillAddressForm = () => {
    const nameInput = document.getElementById('shipName');
    if (!nameInput) return;

    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(ADDRESS_STORAGE_KEY)) || {}; } catch (e) { saved = {}; }

    const fill = (id, value, fallback) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.value = value || fallback || '';
        el.removeAttribute('aria-invalid');
    };

    fill('shipName', saved.recipient_name, currentUser ? currentUser.name : '');
    fill('shipPhone', saved.phone);
    fill('shipAddress', saved.address);
    fill('shipCity', saved.city);
    fill('shipNote', saved.address_note);
};

const validateAddressForm = () => {
    const values = getAddressFormValues();
    const requiredIds = [
        ['shipName', values.recipient_name],
        ['shipPhone', values.phone],
        ['shipAddress', values.address],
        ['shipCity', values.city]
    ];

    let firstInvalid = null;
    requiredIds.forEach(([id, value]) => {
        const el = document.getElementById(id);
        if (!el) return;
        const bad = !value;
        el.setAttribute('aria-invalid', String(bad));
        if (bad && !firstInvalid) firstInvalid = el;
    });

    if (firstInvalid) {
        showToast('Lengkapi alamat pengiriman terlebih dahulu', 'error');
        firstInvalid.focus();
        return null;
    }

    if (values.phone.replace(/\D/g, '').length < 8) {
        const phoneEl = document.getElementById('shipPhone');
        if (phoneEl) {
            phoneEl.setAttribute('aria-invalid', 'true');
            phoneEl.focus();
        }
        showToast('Nomor HP belum valid', 'error');
        return null;
    }

    try { localStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(values)); } catch (e) { /* penyimpanan penuh, abaikan */ }
    return values;
};

// ---------- PAYMENT ----------
const generateOrderId = () => {
    return 'KueKu-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).substring(2, 5).toUpperCase();
};

const getCartGroups = () => {
    const groups = new Map();

    cart.forEach(item => {
        const rawProducerId = item.producer_id;
        const producerId = rawProducerId !== null && rawProducerId !== undefined && rawProducerId !== ''
            ? Number(rawProducerId)
            : null;
        const key = Number.isFinite(producerId) ? `p${producerId}` : `n-${item.producer || 'tanpa-toko'}`;

        if (!groups.has(key)) {
            groups.set(key, {
                key,
                producer_id: producerId,
                seller_name: item.producer || 'Toko KueKu',
                items: [],
                subtotal: 0,
                total_items: 0,
                discount: 0,
                shipping: 0,
                total: 0
            });
        }

        const group = groups.get(key);
        group.items.push(item);
        group.subtotal += item.price * item.quantity;
        group.total_items += item.quantity;
    });

    return [...groups.values()];
};

const renderPaymentSummary = () => {
    const summaryEl = document.getElementById('paymentOrderSummary');
    if (!summaryEl || !currentOrder) return;

    const groups = currentOrder.groups || [];

    const groupsHtml = groups.map(group => {
        const itemsHtml = group.items.map(item => `
            <div class="order-summary-item">
                <div class="order-summary-left">
                    <span class="order-item-icon">${imgTag(item.image, item.name, 'order-photo')}</span>
                    <div>
                        <span class="order-item-name">${escapeHTML(item.name)}</span>
                        <span class="order-item-qty">${item.quantity} x ${formatPrice(item.price)}</span>
                    </div>
                </div>
                <span class="order-item-subtotal">${formatPrice(item.price * item.quantity)}</span>
            </div>
        `).join('');

        return `
            <div class="order-seller-group">
                <div class="order-seller-head">
                    <span><i class="fas fa-store" aria-hidden="true"></i> ${escapeHTML(group.seller_name)}</span>
                    <span>${group.total_items} item</span>
                </div>
                <div class="order-items-list">${itemsHtml}</div>
                <div class="order-seller-totals">
                    <div class="order-total-row"><span>Subtotal toko</span><span>${formatPrice(group.subtotal)}</span></div>
                    ${group.discount > 0 ? `<div class="order-total-row order-discount-row"><span><i class="fas fa-ticket-alt" aria-hidden="true"></i> Diskon</span><span>- ${formatPrice(group.discount)}</span></div>` : ''}
                    <div class="order-total-row"><span>Ongkir${group.shipping === 0 ? ' (Gratis)' : ''}</span><span>${formatPrice(group.shipping)}</span></div>
                </div>
            </div>
        `;
    }).join('');

    summaryEl.innerHTML = `
        <div class="order-id-badge">Checkout #${escapeHTML(currentOrder.id)} · ${groups.length} penjual</div>
        ${groupsHtml}
        <div class="order-summary-totals">
            <div class="order-total-row"><span>Subtotal (${currentOrder.totalItems} item)</span><span>${formatPrice(currentOrder.subtotal)}</span></div>
            ${currentOrder.discount > 0 ? `<div class="order-total-row order-discount-row"><span><i class="fas fa-ticket-alt"></i> Diskon ${currentOrder.voucherCode ? '(' + escapeHTML(currentOrder.voucherCode) + ')' : ''}</span><span>- ${formatPrice(currentOrder.discount)}</span></div>` : ''}
            <div class="order-total-row"><span>Total Ongkir${currentOrder.shipping === 0 ? ' (Gratis)' : ''}</span><span>${formatPrice(currentOrder.shipping)}</span></div>
            <div class="order-total-row order-total-final"><span>Total Pembayaran</span><span>${formatPrice(currentOrder.total)}</span></div>
        </div>
    `;
};

// ---------- VOUCHER ----------
// Kode tidak ditampilkan ke publik. Validasi lewat server saat checkout.
const renderVoucherHint = () => {
    const hint = document.getElementById('voucherHint');
    if (!hint) return;
    hint.innerHTML = '<i class="fas fa-ticket-alt" aria-hidden="true"></i> Punya kode promo? Isi kolom voucher lalu klik Pakai.';
};

const applyVoucher = async () => {
    const input = document.getElementById('voucherInput');
    const hint = document.getElementById('voucherHint');
    const appliedBox = document.getElementById('voucherApplied');
    if (!input || !currentOrder) return;

    const code = input.value.trim().toUpperCase();
    if (!code) {
        showToast('Masukkan kode promo terlebih dahulu', 'error');
        return;
    }

    try {
        const data = await api('api/vouchers.php', {
            method: 'POST',
            body: JSON.stringify({ code, subtotal: currentOrder.subtotal })
        });
        const v = data.voucher;
        appliedVoucher = {
            code: v.code,
            type: v.type,
            value: parseInt(v.value, 10) || 0,
            min: parseInt(v.min_spend, 10) || 0,
            label: v.label || v.code
        };
        recalcOrderTotals();
        renderPaymentSummary();

        if (hint) hint.style.display = 'none';
        appliedBox.style.display = 'flex';
        appliedBox.innerHTML = `
            <i class="fas fa-check-circle"></i>
            <span><strong>${escapeHTML(code)}</strong> — ${escapeHTML(appliedVoucher.label)} dipakai${currentOrder.shipping === 0 && appliedVoucher.type === 'shipping' ? ' · Ongkir jadi Rp0' : ''}</span>
            <button type="button" onclick="removeVoucher()"><i class="fas fa-times"></i></button>
        `;
        showToast(`Kode ${code} dipakai`, 'success');
    } catch (err) {
        appliedVoucher = null;
        recalcOrderTotals();
        renderPaymentSummary();
        if (appliedBox) {
            appliedBox.style.display = 'none';
            appliedBox.innerHTML = '';
        }
        if (hint) hint.style.display = '';
        showToast(err.message || 'Kode promo tidak valid', 'error');
    }
};

const removeVoucher = () => {
    appliedVoucher = null;
    const input = document.getElementById('voucherInput');
    const hint = document.getElementById('voucherHint');
    const appliedBox = document.getElementById('voucherApplied');
    if (input) input.value = '';
    if (hint) hint.style.display = '';
    if (appliedBox) {
        appliedBox.style.display = 'none';
        appliedBox.innerHTML = '';
    }
    recalcOrderTotals();
    renderPaymentSummary();
    showToast('Voucher dibatalkan', 'info');
};

const recalcOrderTotals = () => {
    if (!currentOrder) return;

    const groups = getCartGroups();
    const subtotal = groups.reduce((sum, group) => sum + group.subtotal, 0);
    const totalItems = groups.reduce((sum, group) => sum + group.total_items, 0);

    let discountTotal = 0;
    let shippingVoucher = false;
    let voucherCode = null;

    if (appliedVoucher) {
        voucherCode = appliedVoucher.code;
        if (appliedVoucher.type === 'percent') {
            discountTotal = Math.min(Math.round(subtotal * appliedVoucher.value / 100), subtotal);
        } else if (appliedVoucher.type === 'flat') {
            discountTotal = Math.min(appliedVoucher.value, subtotal);
        } else if (appliedVoucher.type === 'shipping') {
            shippingVoucher = true;
        }
    }

    let allocated = 0;
    const lastIndex = groups.length - 1;

    groups.forEach((group, index) => {
        group.shipping = shippingVoucher ? 0 : (group.total_items >= 3 ? 0 : 10000);

        if (discountTotal > 0) {
            if (index === lastIndex) {
                group.discount = Math.min(discountTotal - allocated, group.subtotal);
            } else {
                group.discount = Math.min(
                    Math.floor(discountTotal * group.subtotal / Math.max(1, subtotal)),
                    group.subtotal
                );
            }
            allocated += group.discount;
        } else {
            group.discount = 0;
        }
    });

    // Rapikan sisa pembulatan supaya total diskon tiap toko sama dengan diskon checkout.
    let discountDelta = discountTotal - allocated;
    for (const group of groups) {
        if (discountDelta === 0) break;
        const room = discountDelta > 0
            ? group.subtotal - group.discount
            : group.discount;
        const move = discountDelta > 0
            ? Math.min(discountDelta, room)
            : Math.max(discountDelta, -room);
        group.discount += move;
        discountDelta -= move;
    }

    groups.forEach(group => {
        group.total = Math.max(0, group.subtotal - group.discount) + group.shipping;
    });

    currentOrder.groups = groups;
    currentOrder.subtotal = subtotal;
    currentOrder.totalItems = totalItems;
    currentOrder.discount = discountTotal;
    currentOrder.shipping = groups.reduce((sum, group) => sum + group.shipping, 0);
    currentOrder.voucherCode = voucherCode;
    currentOrder.total = Math.max(0, subtotal - discountTotal) + currentOrder.shipping;
};

// Nomor Virtual Account dibuat otomatis dari kode bank + ID pesanan
const VA_BANK_CODES = { bca: '42899', mandiri: '89088', bri: '26307', bni: '98800' };

const generateVANumber = (method) => {
    const bankCode = VA_BANK_CODES[method];
    if (!bankCode) return null;

    const seed = (currentOrder ? currentOrder.id : generateOrderId()).replace(/[^A-Za-z0-9]/g, '');
    let digits = '';
    for (let i = 0; i < seed.length && digits.length < 11; i++) {
        digits += seed.charCodeAt(i) % 10;
    }
    while (digits.length < 11) digits += Math.floor(Math.random() * 10);

    return (bankCode + digits).replace(/(\d{4})(?=\d)/g, '$1 ');
};

const renderPaymentInstructions = (method) => {
    const container = document.getElementById('paymentInstructions');
    if (!container) return;

    const info = PAYMENT_INSTRUCTIONS[method];
    if (!info) { container.innerHTML = ''; return; }

    const va = generateVANumber(method);
    const accountValue = va || info.account;

    const stepsHtml = info.steps.map((step, i) => `
        <li><span class="step-num">${i + 1}</span> ${step.replace('{{VA}}', accountValue)}</li>
    `).join('');

    const accountHtml = accountValue !== '-' ? `
        <div class="payment-account-box">
            <span class="payment-account-label">${va ? 'Nomor Virtual Account' : 'Nomor Tujuan'}</span>
            <span class="payment-account-number" id="paymentAccountNumber">${accountValue}</span>
            <button class="copy-btn" onclick="copyPaymentNumber('${accountValue}')"><i class="fas fa-copy"></i> Salin</button>
        </div>
    ` : '';

    const qrisHtml = method === 'qris' ? `
        <div class="qris-placeholder">
            <i class="fas fa-qrcode" style="font-size:4rem;color:var(--red);"></i>
            <p>Scan QRIS ini untuk membayar</p>
            <span style="font-size:0.8rem;color:var(--ink-soft);">Berlaku selama 30 menit</span>
        </div>
    ` : '';

    const codInfo = method === 'cod' ? `
        <div class="cod-info-box">
            <i class="fas fa-info-circle"></i>
            <span>Pembayaran dilakukan secara tunai saat pesanan diterima. Pastikan Anda menyiapkan uang pas.</span>
        </div>
    ` : '';

    container.innerHTML = `
        <div class="payment-instruction-card">
            <div class="payment-instruction-header">
                <i class="${info.icon}" style="font-size:1.5rem;color:var(--red);"></i>
                <div>
                    <h4>${info.bank}</h4>
                    <span style="font-size:0.8rem;color:var(--ink-soft);">a/n ${info.name}</span>
                </div>
            </div>
            ${accountHtml}
            ${qrisHtml}
            ${codInfo}
            <ol class="payment-steps-list">${stepsHtml}</ol>
        </div>
    `;
};

const selectPaymentMethod = (method) => {
    selectedPaymentMethod = method;
    document.querySelectorAll('.payment-method').forEach(btn => {
        const on = btn.dataset.method === method;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-pressed', String(on));
    });
    renderPaymentInstructions(method);
};

const copyPaymentNumber = (number) => {
    const fallbackCopy = () => {
        const ta = document.createElement('textarea');
        ta.value = number;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-9999px;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        showToast(ok ? 'Nomor rekening disalin!' : 'Gagal menyalin', ok ? 'success' : 'error');
    };

    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(number).then(() => {
            showToast('Nomor rekening disalin!', 'success');
        }).catch(fallbackCopy);
    } else {
        fallbackCopy();
    }
};

const processCheckout = () => {
    if (!cart.length) {
        showToast('Keranjang masih kosong!', 'error');
        return;
    }

    if (!currentUser) {
        showToast('Silakan login terlebih dahulu!', 'error');
        showLoginModal();
        return;
    }

    const paymentModal = document.getElementById('paymentModal');
    const step1 = document.getElementById('paymentStep1');
    if (!paymentModal || !step1) {
        showToast('Halaman ini belum siap untuk checkout. Buka katalog di beranda.', 'error');
        return;
    }

    const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

    appliedVoucher = null;
    const voucherInput = document.getElementById('voucherInput');
    const voucherHint = document.getElementById('voucherHint');
    const voucherApplied = document.getElementById('voucherApplied');
    if (voucherInput) voucherInput.value = '';
    if (voucherHint) voucherHint.style.display = '';
    if (voucherApplied) { voucherApplied.style.display = 'none'; voucherApplied.innerHTML = ''; }

    currentOrder = {
        id: generateOrderId(),
        items: [...cart],
        groups: getCartGroups(),
        subtotal,
        shipping: 0,
        discount: 0,
        voucherCode: null,
        total: subtotal,
        totalItems,
        date: new Date().toLocaleString('id-ID'),
        createdAt: Date.now(),
        status: 'Menunggu Pembayaran',
        customer: currentUser.name,
        paymentMethod: null,
        shippingAddress: null
    };
    recalcOrderTotals();

    prefillAddressForm();
    renderPaymentSummary();
    selectPaymentMethod('bca');
    if (dom.cartSidebar?.classList.contains('open')) toggleCart();

    step1.style.display = '';
    document.getElementById('paymentStep2').style.display = 'none';
    paymentModal.classList.add('active');
    document.body.style.overflow = 'hidden';
};

const confirmPayment = () => {
    if (!currentOrder) return;

    const shippingAddress = validateAddressForm();
    if (!shippingAddress) return;
    currentOrder.shippingAddress = shippingAddress;

    const confirmBtn = document.getElementById('confirmPaymentBtn');
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memproses...';

    currentOrder.paymentMethod = selectedPaymentMethod;

    setTimeout(() => {
        document.getElementById('paymentStep1').style.display = 'none';
        document.getElementById('paymentStep2').style.display = '';

        const statusIcon = document.getElementById('paymentStatusIcon');
        const statusTitle = document.getElementById('paymentStatusTitle');
        const statusDesc = document.getElementById('paymentStatusDesc');
        const statusDetail = document.getElementById('paymentStatusDetail');
        const doneBtn = document.getElementById('paymentDoneBtn');

        statusIcon.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        statusIcon.className = 'payment-status-icon processing';
        statusTitle.textContent = 'Memproses Pembayaran...';
        statusDesc.textContent = 'Mohon tunggu sebentar';
        statusDetail.innerHTML = '';
        doneBtn.style.display = 'none';

        setTimeout(async () => {
            try {
                // Simpan pesanan ke database MySQL via API
                const data = await api('api/orders.php', {
                    method: 'POST',
                    body: JSON.stringify({
                        items: currentOrder.items.map(i => ({ id: i.id, quantity: i.quantity })),
                        voucher_code: currentOrder.voucherCode || '',
                        payment_method: selectedPaymentMethod,
                        recipient_name: shippingAddress.recipient_name,
                        phone: shippingAddress.phone,
                        address: shippingAddress.address,
                        city: shippingAddress.city,
                        address_note: shippingAddress.address_note
                    })
                });

                const savedOrders = Array.isArray(data.orders)
                    ? data.orders
                    : (data.order ? [data.order] : []);
                const summary = data.summary || {
                    subtotal: currentOrder.subtotal,
                    discount: currentOrder.discount,
                    shipping: currentOrder.shipping,
                    total: currentOrder.total,
                    total_items: currentOrder.totalItems,
                    seller_count: savedOrders.length
                };

                if (!savedOrders.length) {
                    throw new Error('Server tidak mengembalikan data pesanan.');
                }

                currentOrder.id = savedOrders[0].order_code;
                currentOrder.orders = savedOrders;
                currentOrder.status = savedOrders[0].status || 'Diproses';
                currentOrder.subtotal = summary.subtotal;
                currentOrder.discount = summary.discount;
                currentOrder.shipping = summary.shipping;
                currentOrder.total = summary.total;
                currentOrder.sellerCount = summary.seller_count || savedOrders.length;

                // Sinkronkan stok & terjual dari server
                await refreshProducts();
                cart = cart.filter(cartItem => !currentOrder.items.some(item => item.id === cartItem.id));
                updateCartUI();
                renderProducts();

                orderHistory.push(...savedOrders);

                statusIcon.innerHTML = '<i class="fas fa-check-circle"></i>';
                statusIcon.className = 'payment-status-icon success';
                statusTitle.textContent = 'Pembayaran Berhasil!';
                statusDesc.textContent = 'Pesanan Anda sedang diproses';
                const ordersHtml = savedOrders.map(order => `
                    <div class="success-order-row">
                        <span><strong>${escapeHTML(order.order_code)}</strong><br><small>${escapeHTML(order.seller_name || 'Penjual')}</small></span>
                        <strong>${formatPrice(order.total)}</strong>
                    </div>
                `).join('');

                statusDetail.innerHTML = `
                    <div class="payment-success-detail">
                        <div class="success-row"><span>Jumlah Pesanan</span><strong>${savedOrders.length} penjual</strong></div>
                        <div class="success-order-list">${ordersHtml}</div>
                        <div class="success-row"><span>Metode Bayar</span><strong>${escapeHTML(PAYMENT_INSTRUCTIONS[selectedPaymentMethod]?.bank || selectedPaymentMethod)}</strong></div>
                        <div class="success-row"><span>Dikirim ke</span><strong>${escapeHTML(shippingAddress.recipient_name)} · ${escapeHTML(shippingAddress.city)}</strong></div>
                        ${currentOrder.voucherCode ? `<div class="success-row"><span>Voucher</span><strong>${escapeHTML(currentOrder.voucherCode)}</strong></div>` : ''}
                        <div class="success-row"><span>Total</span><strong style="color:var(--red);">${formatPrice(summary.total)}</strong></div>
                        <div class="success-row"><span>Status</span><strong style="color:#16a34a;">${escapeHTML(currentOrder.status)}</strong></div>
                    </div>
                `;
                doneBtn.style.display = '';
            } catch (err) {
                statusIcon.innerHTML = '<i class="fas fa-times-circle"></i>';
                statusIcon.className = 'payment-status-icon failed';
                statusTitle.textContent = 'Pembayaran Gagal';
                statusDesc.textContent = err.message || 'Terjadi kesalahan saat menyimpan pesanan';
                doneBtn.style.display = '';
            } finally {
                updateStatsTargets();
                confirmBtn.disabled = false;
                confirmBtn.innerHTML = '<i class="fas fa-check-circle"></i> Konfirmasi Pembayaran';
            }
        }, 2000);
    }, 1500);
};

const closePaymentModal = () => {
    document.getElementById('paymentModal')?.classList.remove('active');
    const cartOpen = dom.cartSidebar && dom.cartSidebar.classList.contains('open');
    if (!document.querySelector('.modal-overlay.active') && !cartOpen) {
        document.body.style.overflow = '';
    }
    if (currentOrder && currentOrder.status === 'Menunggu Pembayaran') {
        currentOrder = null;
    }
};

// ---------- ORDER HISTORY ----------
// Status pesanan dihitung otomatis oleh server (Diproses → Dikirim → Selesai)
const ORDER_FLOW = ['Menunggu Pembayaran', 'Diproses', 'Dikirim', 'Selesai'];

const syncOrderStatuses = () => false;

// ---------- HITUNG MUNDUR STATUS & CTA RATING ----------
const formatCountdown = (seconds) => {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return minutes > 0
        ? `${minutes} mnt ${String(rest).padStart(2, '0')} dtk`
        : `${rest} dtk`;
};

let historyCountdownTimer = null;

const startHistoryCountdown = () => {
    stopHistoryCountdown();
    historyCountdownTimer = setInterval(() => {
        const nodes = document.querySelectorAll('[data-eta-end]');
        if (!nodes.length) return;

        const now = Date.now();
        let expired = false;

        nodes.forEach((el) => {
            const end = parseInt(el.dataset.etaEnd, 10) || 0;
            const left = Math.max(0, Math.ceil((end - now) / 1000));
            if (left <= 0) expired = true;

            el.querySelectorAll('[data-eta-countdown]').forEach((label) => {
                label.textContent = formatCountdown(left);
            });

            if (left <= 0) {
                const bar = el.querySelector('.order-eta-track > span');
                if (bar) bar.style.width = '100%';
            }
        });

        if (expired) {
            stopHistoryCountdown();
            refreshHistoryList();
        }
    }, 1000);
};

const stopHistoryCountdown = () => {
    if (historyCountdownTimer) clearInterval(historyCountdownTimer);
    historyCountdownTimer = null;
};

const renderOrderEta = (order) => {
    const eta = order.eta;
    if (!eta || !eta.next_status || ['Selesai', 'Batal'].includes(order.status)) return '';

    const end = Date.now() + (Number(eta.seconds_left) || 0) * 1000;
    const progress = Math.max(0, Math.min(100, Number(eta.progress) || 0));
    const label = order.status === 'Diproses' ? 'Pesanan sedang disiapkan' : 'Kurir sedang mengantar';
    const nextLabel = eta.next_status === 'Dikirim' ? 'Dikirim' : 'Selesai';

    return `
        <div class="order-eta" data-eta-end="${end}" data-eta-progress="${progress}">
            <div class="order-eta-head">
                <span><i class="fas fa-truck-fast" aria-hidden="true"></i> ${label}</span>
                <strong class="order-eta-time"><span data-eta-countdown>${formatCountdown(eta.seconds_left)}</span></strong>
            </div>
            <div class="order-eta-track"><span style="width:${progress}%"></span></div>
            <p class="order-eta-note">Otomatis menjadi <strong>${nextLabel}</strong>.</p>
        </div>`;
};

const renderOrderReview = (order) => {
    const review = order.review;
    if (!review) return '';

    if (review.reward) {
        return `
            <div class="order-reward-box">
                <span class="order-reward-icon" aria-hidden="true"><i class="fas fa-ticket"></i></span>
                <div class="order-reward-text">
                    <strong>Voucher ulasan kamu</strong>
                    <p>Kode <code>${escapeHTML(review.reward.code)}</code> · ${escapeHTML(review.reward.label || 'Voucher')}</p>
                </div>
                <button type="button" class="btn btn-sm btn-primary copy-reward-btn" data-reward-code="${escapeHTML(review.reward.code)}">
                    <i class="fas fa-copy" aria-hidden="true"></i> Salin
                </button>
            </div>`;
    }

    const pending = review.pending_items || [];
    if (order.status !== 'Selesai' || !pending.length) return '';

    const buttons = pending.map((item) => `
        <button type="button" class="btn btn-sm btn-outline review-cta-btn"
                data-review-product="${item.id}"
                data-review-name="${escapeHTML(item.name || '')}">
            <i class="fas fa-camera" aria-hidden="true"></i> Ulas ${escapeHTML(item.name || 'Produk')}
        </button>`).join('');

    return `
        <div class="order-review-cta">
            <span class="order-review-icon" aria-hidden="true"><i class="fas fa-star"></i></span>
            <div class="order-review-text">
                <strong>Pesanan selesai!</strong>
                <p>Beri rating dan unggah foto produk untuk mendapat voucher diskon 10%.</p>
            </div>
            <div class="order-review-actions">${buttons}</div>
        </div>`;
};

const copyVoucherCode = (code) => {
    const value = String(code || '').trim();
    if (!value) return;

    const done = () => showToast(`Kode ${value} disalin`, 'success');
    const fallback = () => {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-9999px;opacity:0;';
        document.body.appendChild(ta);
        ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        showToast(ok ? `Kode ${value} disalin` : 'Gagal menyalin kode', ok ? 'success' : 'error');
    };

    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(value).then(done).catch(fallback);
    } else {
        fallback();
    }
};

const applyRewardVoucher = (code) => {
    const value = String(code || '').trim();
    if (!value) return;

    const input = document.getElementById('voucherInput');
    if (input && currentOrder) {
        const modal = document.getElementById('paymentModal');
        if (modal && !modal.classList.contains('active')) {
            modal.classList.add('active');
            const step1 = document.getElementById('paymentStep1');
            const step2 = document.getElementById('paymentStep2');
            if (step1) step1.style.display = '';
            if (step2) step2.style.display = 'none';
        }
        input.value = value;
        document.getElementById('rewardModal')?.remove();
        applyVoucher();
        return;
    }

    copyVoucherCode(value);
    showToast('Kode disalin. Tempel saat checkout.', 'info');
};

const openStandaloneReview = async (productId, productName) => {
    document.getElementById('standaloneReviewModal')?.remove();

    const modal = document.createElement('div');
    modal.id = 'standaloneReviewModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content" style="max-width:520px;max-height:85vh;overflow-y:auto;" role="dialog" aria-modal="true" aria-labelledby="standaloneReviewTitle">
            <div class="modal-header">
                <div class="modal-brand">
                    <span class="modal-logo-icon" aria-hidden="true">KK</span>
                    <span class="modal-logo-text" id="standaloneReviewTitle">Ulasan Produk</span>
                </div>
                <button type="button" class="modal-close" data-close-standalone aria-label="Tutup ulasan">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
            <h3 style="font-family:var(--font-display);font-size:1.1rem;margin:0.2rem 0 0.4rem;">${escapeHTML(productName || 'Produk')}</h3>
            <div id="standaloneReviewSlot" class="review-section-slot"></div>
        </div>`;
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('active'));

    modal.querySelector('[data-close-standalone]')?.addEventListener('click', () => modal.remove());

    const slot = modal.querySelector('#standaloneReviewSlot');
    try {
        const data = await api(`api/reviews.php?product_id=${productId}`);
        REVIEW_STATE.productId = productId;
        prepareReviewState(data);
        slot.innerHTML = renderReviewSection(data);
        const form = slot.querySelector('#reviewForm');
        if (form && data.my_review) {
            setReviewRating(slot, data.my_review.rating);
        }
        bindReviewSection(slot);
    } catch (err) {
        slot.innerHTML = `<p class="review-error">${escapeHTML(err.message || 'Gagal memuat ulasan.')}</p>`;
    }
};

const openReviewForProduct = (productId, productName = '') => {
    if (!productId) return;
    closeHistoryModal();

    const exists = PRODUCTS.some((p) => p.id === productId);
    if (!exists) {
        openStandaloneReview(productId, productName);
        return;
    }

    openProductDetail(productId);
    setTimeout(() => {
        document.getElementById('reviewSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 350);
};

const bindHistoryActions = (root) => {
    bindRefundButtons(root);
    if (!root) return;

    root.querySelectorAll('.review-cta-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            openReviewForProduct(parseInt(btn.dataset.reviewProduct, 10), btn.dataset.reviewName || '');
        });
    });

    root.querySelectorAll('.copy-reward-btn').forEach((btn) => {
        btn.addEventListener('click', () => copyVoucherCode(btn.dataset.rewardCode || ''));
    });
};

const renderOrderTimeline = (status) => {
    const currentIndex = ORDER_FLOW.indexOf(status);
    return `
        <div class="order-timeline">
            ${ORDER_FLOW.map((step, i) => `
                <div class="timeline-step ${i < currentIndex ? 'done' : ''} ${i === currentIndex ? 'current' : ''}">
                    <span class="timeline-dot">${i < currentIndex ? '<i class="fas fa-check"></i>' : i + 1}</span>
                    <span class="timeline-label">${step}</span>
                </div>
            `).join('')}
        </div>
    `;
};

// ---------- PENGEMBALIAN BARANG (tidak sesuai pesanan) ----------
const REFUND_CATEGORY_OPTIONS = [
    'Kemasan rusak',
    'Isi tidak sesuai deskripsi',
    'Salah kirim produk',
    'Basi / tidak layak',
    'Jumlah kurang',
    'Lainnya'
];

const refundStatusClass = (status) => 'refund-' + String(status || '').toLowerCase().replace(/\s+/g, '-');

const historyItemHTML = (order, item) => {
    const eligible = ['Dikirim', 'Selesai'].includes(order.status);
    const reviewedTag = item.reviewed
        ? '<span class="review-pill is-done"><i class="fas fa-check" aria-hidden="true"></i> Dinilai</span>'
        : '';
    let extra = '';

    if (item.refund) {
        const note = item.refund.seller_note
            ? ` title="Catatan penjual: ${escapeHTML(item.refund.seller_note)}"`
            : '';
        extra = `<span class="refund-pill ${refundStatusClass(item.refund.status)}"${note}>
                    <i class="fas fa-rotate-left" aria-hidden="true"></i> ${escapeHTML(item.refund.status)}
                 </span>`;
    } else if (eligible && item.order_item_id) {
        extra = `<button type="button" class="refund-open-btn" data-order-item="${item.order_item_id}" data-product="${escapeHTML(item.name)}">
                    <i class="fas fa-circle-exclamation" aria-hidden="true"></i> Barang tidak sesuai?
                 </button>`;
    }

    return `
        <div class="history-item-block">
            <span class="history-item">${imgTag(item.image, item.name, 'history-photo')} ${escapeHTML(item.name)} (${item.quantity}) ${reviewedTag}</span>
            ${extra}
        </div>`;
};

const bindRefundButtons = (root) => {
    if (!root) return;
    root.querySelectorAll('.refund-open-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            openRefundForm(parseInt(btn.dataset.orderItem, 10), btn.dataset.product || '');
        });
    });
};

const closeRefundModal = () => {
    const modal = document.getElementById('refundModal');
    if (modal) modal.remove();
};

const refreshHistoryList = async () => {
    const list = document.getElementById('historyList');
    if (!list) return;

    try {
        const data = await api('api/orders.php');
        orderHistory = data.orders || [];
        list.innerHTML = historyCardsHTML(orderHistory);
        bindHistoryActions(list);
        startHistoryCountdown();
    } catch (err) {
        showToast(err.message || 'Gagal memuat riwayat pesanan', 'error');
    }
};

const openRefundForm = (orderItemId, productName) => {
    if (!orderItemId) return;
    closeRefundModal();

    const modal = document.createElement('div');
    modal.id = 'refundModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content refund-modal" role="dialog" aria-modal="true" aria-labelledby="refundTitle">
            <div class="modal-header">
                <div class="modal-brand">
                    <span class="modal-logo-icon" aria-hidden="true">KK</span>
                    <span class="modal-logo-text" id="refundTitle">Ajukan Pengembalian</span>
                </div>
                <button type="button" class="modal-close" data-refund-close aria-label="Tutup form pengembalian">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
            <form id="refundForm" class="refund-form" novalidate>
                <p class="refund-product">Produk: <strong>${escapeHTML(productName)}</strong></p>
                <label class="refund-label" for="refundCategory">Jenis masalah</label>
                <select id="refundCategory" class="refund-select">
                    ${REFUND_CATEGORY_OPTIONS.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('')}
                </select>
                <label class="refund-label" for="refundReason">Ceritakan masalahnya</label>
                <textarea id="refundReason" class="refund-textarea" maxlength="1000" minlength="10" rows="4"
                          placeholder="Contoh: kue yang diterima basi dan berbau asam, kemasan juga penyok." required></textarea>
                <div class="refund-foot">
                    <span class="refund-char-count" id="refundCharCount">0/1000</span>
                    <div class="refund-actions">
                        <button type="button" class="btn btn-outline" data-refund-close>Batal</button>
                        <button type="submit" class="btn btn-primary" id="refundSubmitBtn">
                            <i class="fas fa-paper-plane" aria-hidden="true"></i> Kirim ke Penjual
                        </button>
                    </div>
                </div>
                <p class="refund-error" id="refundError" role="alert" hidden></p>
            </form>
        </div>`;
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('active'));

    modal.querySelectorAll('[data-refund-close]').forEach(btn => {
        btn.addEventListener('click', closeRefundModal);
    });

    const reasonInput = modal.querySelector('#refundReason');
    const counter = modal.querySelector('#refundCharCount');
    reasonInput.addEventListener('input', () => {
        counter.textContent = `${reasonInput.value.length}/1000`;
    });

    modal.querySelector('#refundForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        const errorEl = modal.querySelector('#refundError');
        const submitBtn = modal.querySelector('#refundSubmitBtn');
        const category = modal.querySelector('#refundCategory').value;
        const reason = reasonInput.value.trim();

        errorEl.hidden = true;
        if (reason.length < 10) {
            errorEl.textContent = 'Ceritakan dulu masalahnya (minimal 10 karakter).';
            errorEl.hidden = false;
            return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Mengirim...';

        try {
            const data = await api('api/refunds.php?action=create', {
                method: 'POST',
                body: JSON.stringify({ order_item_id: orderItemId, category, reason })
            });
            showToast(data.message || 'Pengajuan pengembalian dikirim.', 'success');
            closeRefundModal();
            await refreshHistoryList();
        } catch (err) {
            errorEl.textContent = err.message || 'Gagal mengirim pengajuan.';
            errorEl.hidden = false;
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-paper-plane" aria-hidden="true"></i> Kirim ke Penjual';
        }
    });
};

const historyCardsHTML = (myOrders) => myOrders.map(o => `
                <div class="history-card">
                    <div class="history-card-head">
                        <span class="history-id">#${escapeHTML(o.order_code)}</span>
                        <span class="history-status">${escapeHTML(o.status)}</span>
                    </div>
                    ${renderOrderTimeline(o.status)}
                    ${renderOrderEta(o)}
                    <div class="history-meta">
                        <div><i class="fas fa-calendar-alt" aria-hidden="true"></i> ${o.order_date}</div>
                        <div><i class="fas fa-box" aria-hidden="true"></i> ${o.total_items} item · <strong>${formatPrice(o.total)}</strong></div>
                        ${o.seller_name ? `<div class="history-seller"><i class="fas fa-store" aria-hidden="true"></i> ${escapeHTML(o.seller_name)}</div>` : ''}
                        <div><i class="fas fa-wallet" aria-hidden="true"></i> ${o.payment_method ? PAYMENT_INSTRUCTIONS[o.payment_method]?.bank || o.payment_method : 'Tidak diketahui'}${o.voucher_code ? ` · Voucher <strong>${escapeHTML(o.voucher_code)}</strong>` : ''}</div>
                        ${o.address ? `<div><i class="fas fa-map-marker-alt" aria-hidden="true"></i> ${escapeHTML(o.recipient_name || '')} · ${escapeHTML(o.address)}, ${escapeHTML(o.city || '')}</div>` : ''}
                        <div class="history-items">${o.items.map(i => historyItemHTML(o, i)).join('')}</div>
                    </div>
                    ${renderOrderReview(o)}
                </div>
            `).join('');

const viewOrderHistory = async () => {
    if (!currentUser) {
        showToast('Silakan login untuk melihat riwayat pesanan', 'error');
        showLoginModal();
        return;
    }

    let myOrders;
    try {
        const data = await api('api/orders.php');
        // API sudah memfilter sesuai peran (pembeli = miliknya, admin = semua)
        myOrders = data.orders || [];
        orderHistory = myOrders;
    } catch (err) {
        showToast(err.message || 'Gagal memuat riwayat pesanan', 'error');
        return;
    }

    if (!myOrders.length) {
        showToast('Belum ada riwayat pesanan', 'info');
        return;
    }

    const existing = document.getElementById('historyModal');
    if (existing) {
        // Perbarui isi saja (jangan hapus/buat ulang) supaya fokus pengguna tidak hilang
        const list = document.getElementById('historyList');
        const focusedInside = existing.contains(document.activeElement);
        if (list && !focusedInside) {
            list.innerHTML = historyCardsHTML(myOrders);
            bindHistoryActions(list);
            startHistoryCountdown();
        }
        return;
    }

    const modal = document.createElement('div');
    modal.id = 'historyModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content" style="max-width:560px;max-height:85vh;overflow-y:auto;" role="dialog" aria-modal="true" aria-labelledby="historyTitle">
            <div class="modal-header">
                <div class="modal-brand">
                    <span class="modal-logo-icon" aria-hidden="true">KK</span>
                    <span class="modal-logo-text" id="historyTitle">Riwayat Pesanan</span>
                </div>
                <button type="button" class="modal-close" onclick="closeHistoryModal()" aria-label="Tutup riwayat pesanan">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
            <div id="historyList">
            ${historyCardsHTML(myOrders)}
            </div>
            <div style="margin-top:0.5rem;">
                <button type="button" class="btn btn-outline" onclick="closeHistoryModal()">Tutup</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('active'));
    bindHistoryActions(modal.querySelector('#historyList'));
    startHistoryCountdown();
};

const closeHistoryModal = () => {
    const modal = document.getElementById('historyModal');
    stopHistoryCountdown();
    if (!modal) return;
    const hadFocus = modal.contains(document.activeElement);
    modal.remove();
    if (hadFocus) document.querySelector('.history-btn')?.focus({ preventScroll: true });
};

// Ekspos untuk handler inline & fitur hadiah
window.openReviewForProduct = openReviewForProduct;
window.copyVoucherCode = copyVoucherCode;
window.applyRewardVoucher = applyRewardVoucher;
