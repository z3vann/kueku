/* ============================================================
   KueKu - seller.js | Halaman dashboard penjual
   Ringkasan, produk per produsen, pesanan masuk, pengembalian barang
   ============================================================ */

const getMyProducerId = () => {
    if (!currentUser) return null;
    if (currentUser.producer_id) return parseInt(currentUser.producer_id, 10);
    const byName = PRODUCERS.find(p => p.name === (currentUser.producer_name || currentUser.name));
    return byName ? byName.id : null;
};

const getMyProducts = () => {
    if (currentUser && currentUser.role === 'admin') return PRODUCTS.slice();
    const pid = getMyProducerId();
    if (pid === null) return [];
    return PRODUCTS.filter(p => p.producer_id === pid);
};

// Produk dipisah per produsen. Admin melihat semua produsen dalam grup terpisah,
// penjual hanya melihat grup produknya sendiri.
const buildProductGroups = () => {
    const list = getMyProducts();

    if (currentUser && currentUser.role === 'admin') {
        const map = new Map();
        list.forEach(p => {
            const key = p.producer || 'Tanpa produser';
            if (!map.has(key)) map.set(key, []);
            map.get(key).push(p);
        });
        return [...map.entries()]
            .sort((a, b) => String(a[0]).localeCompare(String(b[0]), 'id'))
            .map(([producer, products]) => ({ producer, products }));
    }

    return [{
        producer: currentUser?.producer_name || currentUser?.name || 'Produk saya',
        products: list
    }];
};

const isSellerPage = () => !!document.getElementById('sellerDashBody');

// ---------- FILTER DASHBOARD (tanpa render ulang, fokus input aman) ----------
const SELLER_FILTERS = { search: '', category: 'all', status: 'all' };

const greetingForHour = () => {
    const hour = new Date().getHours();
    if (hour < 11) return 'Selamat pagi';
    if (hour < 15) return 'Selamat siang';
    if (hour < 18) return 'Selamat sore';
    return 'Selamat malam';
};

const sellerStatHTML = (icon, value, label, variant = '') => `
    <div class="dash-stat ${variant}">
        <span class="dash-stat-icon" aria-hidden="true"><i class="fas ${icon}"></i></span>
        <span class="dash-stat-value">
            <span class="dash-stat-num">${value}</span>
            <span class="dash-stat-label">${label}</span>
        </span>
    </div>`;

const applySellerFilters = () => {
    const search = SELLER_FILTERS.search.trim().toLowerCase();

    document.querySelectorAll('[data-product-row]').forEach((row) => {
        const name = row.dataset.name || '';
        const producer = row.dataset.producer || '';
        const category = row.dataset.category || '';
        const matchSearch = !search || `${name} ${producer}`.includes(search);
        const matchCategory = SELLER_FILTERS.category === 'all' || category === SELLER_FILTERS.category;
        row.hidden = !(matchSearch && matchCategory);
    });

    document.querySelectorAll('[data-order-row]').forEach((row) => {
        const status = row.dataset.orderStatus || '';
        row.hidden = !(SELLER_FILTERS.status === 'all' || status === SELLER_FILTERS.status);
    });

    const rows = [...document.querySelectorAll('[data-product-row]')];
    const visible = rows.filter((row) => !row.hidden).length;
    const empty = document.getElementById('sellerProductEmpty');
    if (empty) empty.hidden = !(rows.length > 0 && visible === 0);
};

const bindSellerDashboard = () => {
    const search = document.getElementById('sellerProductSearch');
    search?.addEventListener('input', () => {
        SELLER_FILTERS.search = search.value;
        applySellerFilters();
    });

    const category = document.getElementById('sellerCategoryFilter');
    category?.addEventListener('change', () => {
        SELLER_FILTERS.category = category.value;
        applySellerFilters();
    });

    document.querySelectorAll('[data-seller-status]').forEach((tab) => {
        tab.addEventListener('click', () => {
            SELLER_FILTERS.status = tab.dataset.sellerStatus || 'all';
            document.querySelectorAll('[data-seller-status]').forEach((other) => {
                const on = other === tab;
                other.classList.toggle('active', on);
                other.setAttribute('aria-pressed', String(on));
            });
            applySellerFilters();
        });
    });

    document.getElementById('sellerRefreshBtn')?.addEventListener('click', () => renderSellerDashboard());

    document.querySelectorAll('[data-refund-review]').forEach((btn) => {
        btn.addEventListener('click', () => {
            openRefundReview(
                parseInt(btn.dataset.refundId, 10),
                btn.dataset.decision || '',
                btn.dataset.product || ''
            );
        });
    });

    applySellerFilters();
};

const formatRefundDate = (raw) => {
    if (!raw) return '-';
    return String(raw).replace('T', ' ').slice(0, 16);
};

const refundStatusPill = (status) => {
    const cls = 'refund-' + String(status || '').toLowerCase().replace(/\s+/g, '-');
    return `<span class="refund-pill ${cls}">${escapeHTML(status)}</span>`;
};

const sellerOrdersRowHTML = (o) => {
    const status = o.status || '-';
    const items = (o.items || []).map(i => `${escapeHTML(i.name)} (${i.quantity})`).join(', ');
    const total = o.seller_total !== null && o.seller_total !== undefined && o.seller_total !== o.subtotal
        ? o.seller_total
        : o.total;
    const eta = o.eta && o.eta.next_status && !['Selesai', 'Batal'].includes(status)
        ? `<br /><span class="muted">${status === 'Diproses' ? 'Disiapkan' : 'Dikirim'} → ${escapeHTML(o.eta.next_status)} · ±${Math.max(0, Number(o.eta.seconds_left) || 0)} dtk</span>`
        : '';
    return `
        <tr data-order-row data-order-status="${escapeHTML(status)}">
            <td><strong>#${escapeHTML(o.order_code)}</strong><br /><span class="muted">${escapeHTML(o.order_date || '')}</span></td>
            <td>${escapeHTML(o.customer || o.recipient_name || '-')}</td>
            <td>${items}</td>
            <td>${formatPrice(total)}</td>
            <td><span class="status-pill status-${escapeHTML(String(status).replace(/\s+/g, '-').toLowerCase())}">${escapeHTML(status)}</span>${eta}</td>
        </tr>`;
};

const sellerProductGroupHTML = (group) => {
    const rows = group.products.length
        ? group.products.map(p => `
            <tr data-product-row
                data-name="${escapeHTML(String(p.name || '').toLowerCase())}"
                data-producer="${escapeHTML(String(p.producer || '').toLowerCase())}"
                data-category="${escapeHTML(p.category || '')}">
                <td>
                    <strong>${imgTag(p.image, p.name, 'table-photo')} ${escapeHTML(p.name)}</strong>
                    <br /><span class="muted">${escapeHTML(p.producer || '')}</span>
                </td>
                <td>${formatPrice(p.price)}</td>
                <td>${p.stock <= 5 ? `<span class="status-pill">${p.stock} (menipis)</span>` : p.stock}</td>
                <td>${p.sold}</td>
                <td class="row-actions">
                    <button type="button" class="btn btn-sm btn-outline" onclick="openProductDetail(${p.id})">Detail</button>
                    <button type="button" class="btn btn-sm btn-outline btn-danger-soft" onclick="deleteProduct(${p.id})">Hapus</button>
                </td>
            </tr>`).join('')
        : '<tr><td colspan="5" class="dash-empty">Belum ada produk. Klik <strong>Upload Produk</strong> di atas untuk mulai jualan.</td></tr>';

    return `
        <div class="dash-panel dash-product-group">
            <div class="dash-panel-head">
                <h2><i class="fas fa-store" aria-hidden="true"></i> ${escapeHTML(group.producer)}</h2>
                <span class="muted">${group.products.length} produk</span>
            </div>
            <div class="dash-table-wrap">
                <table class="dash-table">
                    <thead>
                        <tr><th>Produk</th><th>Harga</th><th>Stok</th><th>Terjual</th><th>Aksi</th></tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        </div>`;
};

const sellerRefundRowHTML = (r) => `
    <tr>
        <td>
            <strong>#${escapeHTML(r.order_code)}</strong><br />
            <span class="muted">${formatRefundDate(r.requested_at)}</span>
        </td>
        <td>
            <strong>${imgTag(r.image, r.product_name, 'table-photo')} ${escapeHTML(r.product_name)}</strong>
            <br /><span class="muted">${r.quantity}x · pembeli ${escapeHTML(r.buyer_name)}</span>
        </td>
        <td>
            <span class="refund-cat">${escapeHTML(r.category)}</span><br />
            <span class="muted">${escapeHTML(r.reason)}</span>
        </td>
        <td>
            ${refundStatusPill(r.status)}
            ${r.seller_note ? `<br /><span class="muted">Catatan: ${escapeHTML(r.seller_note)}</span>` : ''}
        </td>
        <td class="row-actions">
            ${r.status === 'Menunggu Peninjauan' ? `
                <button type="button" class="btn btn-sm btn-primary" data-refund-review data-refund-id="${parseInt(r.id, 10) || 0}" data-decision="Disetujui" data-product="${escapeHTML(r.product_name || '')}">
                    <i class="fas fa-check" aria-hidden="true"></i> Setujui
                </button>
                <button type="button" class="btn btn-sm btn-outline btn-danger-soft" data-refund-review data-refund-id="${parseInt(r.id, 10) || 0}" data-decision="Ditolak" data-product="${escapeHTML(r.product_name || '')}">
                    <i class="fas fa-xmark" aria-hidden="true"></i> Tolak
                </button>` : '<span class="muted">Sudah ditinjau</span>'}
        </td>
    </tr>`;

const closeRefundReviewModal = () => {
    const modal = document.getElementById('refundReviewModal');
    if (modal) modal.remove();
};

const openRefundReview = (id, decision, productName) => {
    if (!id || !['Disetujui', 'Ditolak'].includes(decision)) return;
    closeRefundReviewModal();

    const isApprove = decision === 'Disetujui';
    const modal = document.createElement('div');
    modal.id = 'refundReviewModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content refund-modal" role="dialog" aria-modal="true" aria-labelledby="refundReviewTitle">
            <div class="modal-header">
                <div class="modal-brand">
                    <span class="modal-logo-icon" aria-hidden="true">KK</span>
                    <span class="modal-logo-text" id="refundReviewTitle">${isApprove ? 'Setujui Pengembalian' : 'Tolak Pengembalian'}</span>
                </div>
                <button type="button" class="modal-close" data-review-close aria-label="Tutup dialog">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
            <form id="refundReviewForm" class="refund-form" novalidate>
                <p class="refund-product">Produk: <strong>${escapeHTML(productName)}</strong></p>
                <p class="refund-hint">${isApprove
                    ? 'Jika disetujui, jumlah barang dikembalikan ke stok dan jumlah terjual dikoreksi otomatis.'
                    : 'Tolak bila barang sudah sesuai. Pembeli tetap bisa melihat catatan Anda.'}</p>
                <label class="refund-label" for="refundSellerNote">Catatan untuk pembeli (opsional)</label>
                <textarea id="refundSellerNote" class="refund-textarea" maxlength="500" rows="3"
                          placeholder="${isApprove ? 'Contoh: Mohon kirim balik barangnya, ongkir kami tanggung.' : 'Contoh: Barang sudah sesuai foto, mohon dicek kembali.'}"></textarea>
                <div class="refund-foot">
                    <span class="refund-char-count" id="refundNoteCount">0/500</span>
                    <div class="refund-actions">
                        <button type="button" class="btn btn-outline" data-review-close>Batal</button>
                        <button type="submit" class="btn ${isApprove ? 'btn-primary' : 'btn-outline btn-danger-soft'}" id="refundReviewSubmit">
                            ${isApprove ? 'Setujui Pengembalian' : 'Tolak Pengajuan'}
                        </button>
                    </div>
                </div>
                <p class="refund-error" id="refundReviewError" role="alert" hidden></p>
            </form>
        </div>`;
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('active'));

    modal.querySelectorAll('[data-review-close]').forEach(btn => btn.addEventListener('click', closeRefundReviewModal));

    const noteInput = modal.querySelector('#refundSellerNote');
    const counter = modal.querySelector('#refundNoteCount');
    noteInput.addEventListener('input', () => {
        counter.textContent = `${noteInput.value.length}/500`;
    });

    modal.querySelector('#refundReviewForm').addEventListener('submit', async (event) => {
        event.preventDefault();
        const errorEl = modal.querySelector('#refundReviewError');
        const submitBtn = modal.querySelector('#refundReviewSubmit');

        errorEl.hidden = true;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Menyimpan...';

        try {
            const data = await api('api/refunds.php?action=review', {
                method: 'POST',
                body: JSON.stringify({ id, status: decision, seller_note: noteInput.value.trim() })
            });
            showToast(data.message || 'Pengajuan ditinjau.', 'success');
            closeRefundReviewModal();
            await renderSellerDashboard();
        } catch (err) {
            errorEl.textContent = err.message || 'Gagal menyimpan tinjauan.';
            errorEl.hidden = false;
            submitBtn.disabled = false;
            submitBtn.innerHTML = isApprove ? 'Setujui Pengembalian' : 'Tolak Pengajuan';
        }
    });
};

const renderSellerDashboard = async () => {
    const body = document.getElementById('sellerDashBody');
    if (!body) return;

    if (!currentUser) {
        body.innerHTML = `
            <div class="dash-login-box">
                <h1>Masuk dulu</h1>
                <p>Dashboard ini untuk akun penjual. Masuk atau daftar sebagai Penjual.</p>
                <button type="button" class="btn btn-primary" onclick="showLoginModal()">Masuk</button>
                <button type="button" class="btn btn-outline" onclick="showRegisterForm(); setTimeout(() => selectRegisterRole('producer'), 200);">Daftar Penjual</button>
            </div>`;
        body.setAttribute('aria-busy', 'false');
        return;
    }

    if (currentUser.role !== 'producer' && currentUser.role !== 'admin') {
        body.innerHTML = `
            <div class="dash-login-box">
                <h1>Bukan akun penjual</h1>
                <p>Akun Anda saat ini <strong>Pembeli</strong>. Login dengan akun penjual, atau daftar baru sebagai Penjual.</p>
                <button type="button" class="btn btn-primary" onclick="showLoginModal()">Masuk Akun Penjual</button>
                <button type="button" class="btn btn-outline" onclick="showRegisterForm(); setTimeout(() => selectRegisterRole('producer'), 200);">Daftar Penjual</button>
                <p style="margin-top:1rem;margin-bottom:0;"><a href="index.html">Kembali belanja</a></p>
            </div>`;
        body.setAttribute('aria-busy', 'false');
        return;
    }

    body.innerHTML = '<div class="dash-panel"><p class="dash-empty"><i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Memuat dashboard...</p></div>';
    body.setAttribute('aria-busy', 'true');

    let sales = [];
    let salesError = '';
    let refunds = [];
    let refundsError = '';

    const [salesResult, refundsResult] = await Promise.allSettled([
        api('api/orders.php?scope=sales'),
        api('api/refunds.php?scope=sales')
    ]);

    if (salesResult.status === 'fulfilled') {
        sales = salesResult.value.orders || [];
    } else {
        salesError = salesResult.reason?.message || 'Gagal memuat pesanan masuk';
    }

    if (refundsResult.status === 'fulfilled') {
        refunds = refundsResult.value.refunds || [];
    } else {
        refundsError = refundsResult.reason?.message || 'Gagal memuat pengembalian';
    }

    const myProducts = getMyProducts();
    const groups = buildProductGroups();
    const totalSold = myProducts.reduce((s, p) => s + p.sold, 0);
    const totalStock = myProducts.reduce((s, p) => s + p.stock, 0);
    const revenue = myProducts.reduce((s, p) => s + (p.sold * p.price), 0);
    const pending = sales.filter(o => o.status === 'Diproses' || o.status === 'Menunggu Pembayaran').length;
    const lowStock = myProducts.filter(p => p.stock <= 5).length;
    const pendingRefunds = refunds.filter(r => r.status === 'Menunggu Peninjauan').length;

    const shopName = currentUser.producer_name || currentUser.name || 'Toko Saya';
    const initials = String(shopName).split(/\s+/).filter(Boolean).slice(0, 2)
        .map(w => w[0].toUpperCase()).join('') || 'KK';
    const today = new Date().toLocaleDateString('id-ID', {
        weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });

    const productPanels = groups.length
        ? groups.map(sellerProductGroupHTML).join('')
        : `<div class="dash-panel dash-product-empty">
                <p class="dash-empty">Belum ada produk. Unggah produk pertama Anda supaya pembeli bisa memesan.</p>
                <button type="button" class="btn btn-primary" onclick="openUploadModal()">
                    <i class="fas fa-plus" aria-hidden="true"></i> Upload Produk Pertama
                </button>
            </div>`;

    const orderRows = sales.length
        ? sales.slice(0, 30).map(sellerOrdersRowHTML).join('')
        : '<tr><td colspan="5" class="dash-empty">Belum ada pesanan masuk.</td></tr>';

    const refundRows = refunds.length
        ? refunds.map(sellerRefundRowHTML).join('')
        : '<tr><td colspan="5" class="dash-empty">Belum ada pengajuan pengembalian. Pembeli bisa mengajukan dari Riwayat Pesanan bila barang tidak sesuai.</td></tr>';

    const groupingNote = currentUser.role === 'admin'
        ? `<p class="dash-note"><i class="fas fa-layer-group" aria-hidden="true"></i> Produk dari ${groups.length} produsen ditampilkan terpisah per produsen.</p>`
        : '';

    const statusTabs = [
        ['all', 'Semua'],
        ['Diproses', 'Diproses'],
        ['Dikirim', 'Dikirim'],
        ['Selesai', 'Selesai']
    ].map(([value, label]) => {
        const on = SELLER_FILTERS.status === value;
        return `<button type="button" class="dash-tab ${on ? 'active' : ''}" data-seller-status="${value}" aria-pressed="${on}">${label}</button>`;
    }).join('');

    body.innerHTML = `
        <section class="dash-hero">
            <div class="dash-hero-main">
                <span class="dash-hero-avatar" aria-hidden="true">${escapeHTML(initials)}</span>
                <div class="dash-hero-text">
                    <span class="dash-hero-eyebrow">${greetingForHour()},</span>
                    <h2>${escapeHTML(shopName)}</h2>
                    <p>${escapeHTML(today)} · ${myProducts.length} produk aktif</p>
                </div>
            </div>
            <div class="dash-hero-actions">
                <button type="button" class="btn btn-primary" onclick="openUploadModal()">
                    <i class="fas fa-plus" aria-hidden="true"></i> Upload Produk
                </button>
                <a class="btn btn-outline" href="index.html">
                    <i class="fas fa-store" aria-hidden="true"></i> Lihat Toko
                </a>
                <button type="button" class="btn btn-outline" id="sellerRefreshBtn">
                    <i class="fas fa-rotate" aria-hidden="true"></i> Muat Ulang
                </button>
            </div>
        </section>

        <div class="dash-stats">
            ${sellerStatHTML('fa-box-open', myProducts.length, 'Produk', 'is-info')}
            ${sellerStatHTML('fa-chart-line', totalSold, 'Terjual', '')}
            ${sellerStatHTML('fa-cubes', totalStock, 'Sisa stok', '')}
            ${sellerStatHTML('fa-wallet', formatPrice(revenue), 'Estimasi omzet', 'is-revenue')}
            ${sellerStatHTML('fa-clipboard-list', pending, 'Perlu diproses', pending > 0 ? 'is-warning' : '')}
            ${sellerStatHTML('fa-rotate-left', pendingRefunds, 'Pengembalian baru', pendingRefunds > 0 ? 'is-warning' : '')}
            ${sellerStatHTML('fa-triangle-exclamation', lowStock, 'Stok menipis', lowStock > 0 ? 'is-warning' : '')}
        </div>

        ${groupingNote}

        <section class="dash-products-section">
            <div class="dash-panel">
                <div class="dash-panel-head">
                    <h2><i class="fas fa-box-open" aria-hidden="true"></i> Produk saya</h2>
                    <span class="muted">${myProducts.length} produk</span>
                </div>
                <div class="dash-toolbar">
                    <label class="dash-search" for="sellerProductSearch">
                        <i class="fas fa-magnifying-glass" aria-hidden="true"></i>
                        <input type="search" id="sellerProductSearch" value="${escapeHTML(SELLER_FILTERS.search)}" placeholder="Cari nama produk..." autocomplete="off" />
                    </label>
                    <select id="sellerCategoryFilter" class="dash-filter" aria-label="Filter kategori produk">
                        <option value="all" ${SELLER_FILTERS.category === 'all' ? 'selected' : ''}>Semua kategori</option>
                        <option value="basah" ${SELLER_FILTERS.category === 'basah' ? 'selected' : ''}>Kue Basah</option>
                        <option value="kering" ${SELLER_FILTERS.category === 'kering' ? 'selected' : ''}>Kue Kering</option>
                        <option value="goreng" ${SELLER_FILTERS.category === 'goreng' ? 'selected' : ''}>Kue Goreng</option>
                    </select>
                    <button type="button" class="btn btn-sm btn-primary" onclick="openUploadModal()">
                        <i class="fas fa-plus" aria-hidden="true"></i> Tambah
                    </button>
                </div>
                <p class="dash-empty" id="sellerProductEmpty" hidden>Tidak ada produk yang cocok dengan pencarian.</p>
            </div>
            ${productPanels}
        </section>

        <div class="dash-panel">
            <div class="dash-panel-head">
                <h2><i class="fas fa-clipboard-list" aria-hidden="true"></i> Pesanan masuk</h2>
                <span class="muted">${sales.length} pesanan</span>
            </div>
            <div class="dash-tabs" role="group" aria-label="Filter status pesanan">${statusTabs}</div>
            ${salesError ? `<p class="dash-empty">${escapeHTML(salesError)}</p>` : ''}
            <div class="dash-table-wrap">
                <table class="dash-table">
                    <thead>
                        <tr><th>Pesanan</th><th>Pembeli</th><th>Item</th><th>Total</th><th>Status</th></tr>
                    </thead>
                    <tbody>${orderRows}</tbody>
                </table>
            </div>
        </div>

        <div class="dash-panel">
            <div class="dash-panel-head">
                <h2><i class="fas fa-rotate-left" aria-hidden="true"></i> Pengembalian barang</h2>
                <span class="muted">${refunds.length} pengajuan · ${pendingRefunds} menunggu</span>
            </div>
            ${refundsError ? `<p class="dash-empty">${escapeHTML(refundsError)}</p>` : ''}
            <div class="dash-table-wrap">
                <table class="dash-table">
                    <thead>
                        <tr><th>Pesanan</th><th>Produk</th><th>Masalah</th><th>Status</th><th>Aksi</th></tr>
                    </thead>
                    <tbody>${refundRows}</tbody>
                </table>
            </div>
        </div>
    `;

    bindSellerDashboard();
    body.setAttribute('aria-busy', 'false');
};

// Buka dashboard -> pindah ke halaman khusus
const openSellerDashboard = () => {
    if (isSellerPage()) {
        renderSellerDashboard();
        return;
    }
    if (!currentUser) {
        showToast('Silakan login terlebih dahulu', 'error');
        showLoginModal();
        return;
    }
    if (currentUser.role !== 'producer' && currentUser.role !== 'admin') {
        showToast('Dashboard ini khusus penjual', 'info');
        return;
    }
    window.location.href = 'dashboard.html';
};

const closeSellerDashboard = () => {
    // Kompatibilitas lama - di halaman dashboard tidak ada modal
    const modal = document.getElementById('sellerDashboard');
    if (modal) {
        modal.classList.remove('active');
        setTimeout(() => modal.remove(), 200);
    }
};

window.openSellerDashboard = openSellerDashboard;
window.closeSellerDashboard = closeSellerDashboard;
window.renderSellerDashboard = renderSellerDashboard;
window.openRefundReview = openRefundReview;
