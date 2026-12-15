/* ============================================================
   KueKu - catalog.js | Render produk/produser, filter, rekomendasi, detail produk, toggle panel
   ============================================================ */


// ---------- RENDER PRODUCTS ----------
const cardDelay = (index) => `--card-delay:${Math.min(index * 0.06, 0.48)}s`;

const productCardHTML = (p, index = 0) => {
    const rating = Number(p.rating) || 0;
    const ratingLabel = rating > 0 ? rating.toFixed(1).replace('.', ',') : 'Baru';
    const reviewLabel = p.reviews > 0 ? `(${p.reviews} ulasan)` : '(belum ada ulasan)';

    return `
    <div class="product-card ${p.stock <= 0 ? 'out-of-stock' : ''}" data-product-id="${p.id}" style="${cardDelay(index)}">
        <div class="product-image">
            <button type="button" class="product-image-btn" onclick="openProductDetail(${p.id})" aria-label="Lihat detail ${escapeHTML(p.name)}">
                ${imgTag(p.image, p.name, 'product-photo')}
            </button>
            ${p.badge ? `<span class="product-badge ${['populer','best seller'].includes(p.badge) ? 'popular' : ''}"><i class="fas fa-bolt" aria-hidden="true"></i> ${escapeHTML(p.badge)}</span>` : ''}
            <button type="button" class="wishlist-btn ${isWishlisted(p.id) ? 'active' : ''}" onclick="toggleWishlist(${p.id})" aria-pressed="${isWishlisted(p.id)}" aria-label="${isWishlisted(p.id) ? 'Hapus' : 'Tambahkan'} ${escapeHTML(p.name)} ${isWishlisted(p.id) ? 'dari' : 'ke'} favorit" title="${isWishlisted(p.id) ? 'Hapus dari favorit' : 'Simpan ke favorit'}">
                <i class="fas ${isWishlisted(p.id) ? 'fa-heart' : 'fa-heart'}" aria-hidden="true"></i>
            </button>
            ${p.stock <= 0 ? '<span class="stock-out-tag">Stok Habis</span>' : ''}
        </div>
        <div class="product-info">
            <p class="product-producer"><i class="fas fa-store" aria-hidden="true"></i> ${escapeHTML(p.producer)}</p>
            <h3><button type="button" class="product-title-btn" onclick="openProductDetail(${p.id})">${escapeHTML(p.name)}</button></h3>
            <div class="product-rating">
                <i class="fas fa-star" aria-hidden="true"></i> ${ratingLabel} <span>${reviewLabel}</span>
            </div>
            <p class="product-stock">
                <i class="fas fa-box" aria-hidden="true"></i> Stok ${p.stock}
                <span>· ${p.sold} terjual</span>
            </p>
            <div class="product-price">
                <span class="price">${formatPrice(p.price)}</span>
                <button type="button" class="btn btn-primary btn-sm add-to-cart" data-id="${p.id}" aria-label="${p.stock <= 0 ? 'Stok habis' : 'Tambah'} ${escapeHTML(p.name)}${p.stock <= 0 ? '' : ' ke keranjang'}" ${p.stock <= 0 ? 'disabled' : ''}>
                    <i class="fas fa-${p.stock <= 0 ? 'ban' : 'plus'}" aria-hidden="true"></i> ${p.stock <= 0 ? 'Habis' : 'Tambah'}
                </button>
            </div>
        </div>
    </div>
`;
};

const attachCardEvents = (root) => {
    if (!root) return;
    root.querySelectorAll('.add-to-cart').forEach(btn => {
        btn.addEventListener('click', () => addToCart(parseInt(btn.dataset.id, 10)));
    });
};

const renderProducts = () => {
    if (!dom.productsGrid) return;
    let filtered = [...PRODUCTS];

    if (filteredProducer) {
        filtered = filtered.filter(p => p.producer === filteredProducer);
    }
    if (currentFilter === 'favorit') {
        filtered = filtered.filter(p => isWishlisted(p.id));
    } else if (currentFilter !== 'all') {
        filtered = filtered.filter(p => p.category === currentFilter);
    }
    if (searchQuery.trim()) {
        filtered = linearSearch(filtered, searchQuery);
    }

    const totalBeforeSort = filtered.length;
    filtered = sortProducts(filtered, currentSort);

    const sortLabel = document.getElementById('sortAlgorithm');
    if (sortLabel) {
        const info = sortAlgorithmInfo(currentSort);
        sortLabel.innerHTML =
            `<i class="fas fa-code-branch" aria-hidden="true"></i>` +
            `<span class="sort-algorithm-name">${info.name}</span>` +
            `<span class="sort-algorithm-meta">${info.complexity}</span>`;
        sortLabel.title = `Algoritma: ${info.name} · Kompleksitas ${info.complexity}`;
        sortLabel.setAttribute('aria-label', `Algoritma pengurutan: ${info.name}, ${info.complexity}`);
    }

    if (dom.resultCount) {
        if (totalBeforeSort === 0 && searchQuery.trim()) {
            dom.resultCount.textContent = `Barang tidak ditemukan untuk "${searchQuery.trim()}"`;
            dom.resultCount.classList.add('not-found');
        } else {
            const label = totalBeforeSort === PRODUCTS.length
                ? `Menampilkan semua ${totalBeforeSort} produk`
                : `Menampilkan ${totalBeforeSort} dari ${PRODUCTS.length} produk`;
            dom.resultCount.textContent = label;
            dom.resultCount.classList.remove('not-found');
        }
    }

    const showBack = !!(filteredProducer || searchQuery.trim() || currentFilter !== 'all');
    const backBtn = document.querySelector('.back-to-products');
    const filterTabsEl = document.querySelector('.filter-tabs');

    if (showBack && !backBtn && filterTabsEl) {
        const btn = document.createElement('button');
        btn.className = 'btn btn-outline back-to-products';
        btn.innerHTML = `<i class="fas fa-arrow-left"></i> Kembali ke Semua Produk`;
        btn.style.cssText = 'margin-bottom:1.5rem;display:inline-flex;';
        btn.onclick = resetFilters;
        filterTabsEl.after(btn);
    } else if (!showBack && backBtn) {
        backBtn.remove();
    }

    if (!filtered.length) {
        dom.productsGrid.innerHTML = emptyStateHTML();
        renderRecommendations();
        return;
    }

    let info = '';
    if (currentFilter === 'favorit') {
        info = `
            <div class="filter-info">
                <i class="fas fa-heart" style="color:var(--red);"></i> 
                Favorit saya: <strong>${filtered.length}</strong> produk
            </div>`;
    } else if (filteredProducer) {
        info = `
            <div class="filter-info">
                <i class="fas fa-store" style="color:var(--red);"></i> 
                Menampilkan <strong>${filtered.length}</strong> produk dari <strong>${escapeHTML(filteredProducer)}</strong>
                ${currentFilter !== 'all' ? `· Kategori: <strong>${document.querySelector(`[data-filter="${currentFilter}"]`)?.textContent || escapeHTML(currentFilter)}</strong>` : ''}
            </div>`;
    } else if (searchQuery.trim()) {
        info = `
            <div class="filter-info">
                <i class="fas fa-search" style="color:var(--red);"></i> 
                Hasil: "<strong>${escapeHTML(searchQuery.trim())}</strong>" (${filtered.length} produk)
            </div>`;
    } else if (currentFilter !== 'all') {
        info = `
            <div class="filter-info">
                <i class="fas fa-tag" style="color:var(--red);"></i> 
                Kategori: <strong>${document.querySelector(`[data-filter="${currentFilter}"]`)?.textContent || escapeHTML(currentFilter)}</strong> (${filtered.length} produk)
            </div>`;
    }

    dom.productsGrid.innerHTML = `
        ${info}
        ${filtered.map((p, i) => productCardHTML(p, i)).join('')}
    `;

    attachCardEvents(dom.productsGrid);
    renderRecommendations();
};

// ---------- INFO "BARANG TIDAK DITEMUKAN" ----------
const emptyStateHTML = () => {
    const query = searchQuery.trim();
    const isFav = currentFilter === 'favorit';
    const categoryLabel = document.querySelector(`[data-filter="${currentFilter}"]`)?.textContent?.trim() || '';

    let icon = 'fa-cookie-bite';
    let title = 'Barang tidak ditemukan';
    let desc = 'Coba kata kunci lain, pilih kategori di bawah, atau lihat rekomendasi dari kami.';

    if (isFav) {
        icon = 'fa-heart';
        title = 'Belum ada barang favorit';
        desc = 'Klik ikon hati pada produk untuk menyimpannya ke daftar favoritmu.';
    } else if (query) {
        icon = 'fa-box-open';
        title = 'Barang tidak ditemukan';
        desc = `Maaf, kami tidak menemukan barang untuk <strong>&ldquo;${escapeHTML(query)}&rdquo;</strong>. Periksa ejaan atau coba kata kunci yang lebih umum, misalnya <strong>&ldquo;nastar&rdquo;</strong> atau <strong>&ldquo;kue basah&rdquo;</strong>.`;
    } else if (categoryLabel) {
        icon = 'fa-box-open';
        title = `Belum ada barang di ${escapeHTML(categoryLabel)}`;
        desc = 'Produk untuk kategori ini sedang kosong. Silakan pilih kategori lain di bawah ini.';
    }

    return `
        <div class="empty-state" role="status">
            <div class="empty-icon"><i class="fas ${icon}"></i></div>
            <h3 class="empty-title">${title}</h3>
            <p class="empty-desc">${desc}</p>
            <div class="empty-chips">
                <span class="empty-chips-label">Coba kategori:</span>
                <button class="chip" onclick="quickFilter('basah')"><i class="fas fa-water"></i> Kue Basah</button>
                <button class="chip" onclick="quickFilter('kering')"><i class="fas fa-cookie"></i> Kue Kering</button>
                <button class="chip" onclick="quickFilter('goreng')"><i class="fas fa-fire"></i> Kue Goreng</button>
            </div>
            <div class="empty-actions">
                <button class="btn btn-primary" onclick="resetFilters()">
                    <i class="fas fa-rotate-left"></i> Lihat Semua Produk
                </button>
                <a class="btn btn-outline" href="#recommendBlock" onclick="scrollToRecommend()">
                    <i class="fas fa-arrow-down"></i> Lihat Rekomendasi
                </a>
            </div>
            <p class="empty-note"><i class="fas fa-circle-info"></i> Rekomendasi produk kami tampil tepat di bawah area ini.</p>
        </div>
    `;
};

const quickFilter = (category) => {
    currentFilter = category;
    filteredProducer = null;
    searchQuery = '';
    if (dom.searchInput) dom.searchInput.value = '';
    setActiveFilterTab(category);
    renderProducts();
    dom.productsSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(`Menampilkan kategori ${CATEGORY_LABELS[category] || category}`, 'info');
};

// ---------- REKOMENDASI PRODUK ----------
let recommendOffset = 0;

const getRecommendations = (limit = 4) => {
    if (!PRODUCTS.length) return [];

    return rankRecommendations(PRODUCTS, {
        limit,
        offset: recommendOffset,
        wishlist: [...wishlist],
        cart: cart.map((item) => item.id)
    });
};

const renderRecommendations = () => {
    const grid = document.getElementById('recommendGrid');
    const block = document.getElementById('recommendBlock');
    if (!grid || !block) return;

    const list = getRecommendations(4);
    if (!list.length) {
        block.style.display = 'none';
        return;
    }
    block.style.display = '';

    grid.innerHTML = list.map((p, i) => productCardHTML(p, i)).join('');
    attachCardEvents(grid);

    const reasonEl = document.getElementById('recommendReason');
    if (reasonEl) {
        const hasFav = wishlist.length > 0;
        const hasCart = cart.length > 0;
        reasonEl.innerHTML = hasFav || hasCart
            ? '<i class="fas fa-heart"></i> Dipilih dari kategori favorit &amp; isi keranjangmu, lalu rating dan penjualan.'
            : '<i class="fas fa-star"></i> Rating yang dipercaya, penjualan terbanyak, dan stok yang tersedia.';
    }
};

const refreshRecommendations = () => {
    if (PRODUCTS.length > 4) recommendOffset += 4;
    else recommendOffset += 1;
    renderRecommendations();
    showToast('Rekomendasi disegarkan', 'info');
};

const scrollToRecommend = () => {
    document.getElementById('recommendBlock')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return false;
};

// ---------- RENDER PRODUCERS ----------
const renderProducers = () => {
    if (!dom.producersGrid) return;
    dom.producersGrid.innerHTML = PRODUCERS.map((p, i) => `
        <div class="producer-card" style="${cardDelay(i)}">
            <div class="producer-avatar" aria-hidden="true">${imgTag(p.image, p.name, 'producer-photo')}</div>
            <h3>${escapeHTML(p.name)}</h3>
            <p class="producer-specialty">${escapeHTML(p.specialty)}</p>
            <p class="producer-location"><i class="fas fa-map-marker-alt" style="color:var(--red-light);" aria-hidden="true"></i> ${escapeHTML(p.location)}</p>
            <div class="producer-stats">
                <span><i class="fas fa-star" style="color:var(--gold);" aria-hidden="true"></i> ${p.rating > 0 ? p.rating : 'Baru'}</span>
                <span><i class="fas fa-cake" style="color:var(--red-light);" aria-hidden="true"></i> ${getProductCount(p.name)} produk</span>
                <span><i class="fas fa-calendar" style="color:var(--ink-soft);" aria-hidden="true"></i> ${escapeHTML(p.since)}</span>
            </div>
            <button type="button" class="btn btn-primary btn-sm view-producer" data-name="${escapeHTML(p.name)}" aria-label="Lihat produk dari ${escapeHTML(p.name)}">
                <i class="fas fa-store" aria-hidden="true"></i> Lihat Produk
            </button>
        </div>
    `).join('');

    document.querySelectorAll('.view-producer').forEach(btn => {
        btn.addEventListener('click', () => {
            filteredProducer = btn.dataset.name;
            renderProducts();
            dom.productsSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });
};

// ---------- DETAIL PRODUK ----------
let detailProductId = null;
let detailQty = 1;

const openProductDetail = (id) => {
    const product = PRODUCTS.find(p => p.id === id);
    if (!product) return;
    const modal = document.getElementById('productDetailModal');
    if (!modal) return;

    detailProductId = id;
    detailQty = 1;
    renderProductDetail(id);
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
};

const closeProductDetail = () => {
    const modal = document.getElementById('productDetailModal');
    if (modal) modal.classList.remove('active');
    detailProductId = null;
    const cartOpen = dom.cartSidebar && dom.cartSidebar.classList.contains('open');
    if (!document.querySelector('.modal-overlay.active') && !cartOpen) {
        document.body.style.overflow = '';
    }
};

const renderProductDetail = (id) => {
    const p = PRODUCTS.find(item => item.id === id);
    const body = document.getElementById('productDetailBody');
    if (!p || !body) return;

    const isOwner = currentUser && (
        currentUser.role === 'admin' ||
        (currentUser.producer_name && currentUser.producer_name === p.producer) ||
        currentUser.name === p.producer
    );

    body.innerHTML = `
        <div class="product-detail-body">
            <div class="detail-visual ${p.stock <= 0 ? 'sold-out' : ''}">
                ${imgTag(p.image, p.name, 'detail-photo')}
                ${p.badge ? `<span class="product-badge ${['populer','best seller'].includes(p.badge) ? 'popular' : ''}">${escapeHTML(p.badge)}</span>` : ''}
                ${p.stock <= 0 ? '<span class="stock-out-tag">Stok Habis</span>' : ''}
            </div>
            <div class="detail-info">
                <p class="detail-producer"><i class="fas fa-store" aria-hidden="true"></i> ${escapeHTML(p.producer)} · ${escapeHTML(CATEGORY_LABELS[p.category] || p.category)}</p>
                <h2 class="detail-title">${escapeHTML(p.name)}</h2>
                <div class="product-rating">
                    <i class="fas fa-star" aria-hidden="true"></i> ${p.rating}
                    <span>(${p.reviews} ulasan · ${p.sold} terjual)</span>
                </div>
                <p class="detail-desc">${escapeHTML(p.description)}</p>
                <div class="detail-meta">
                    <span class="${p.stock <= 0 ? 'is-out' : ''}"><i class="fas fa-box" aria-hidden="true"></i> Stok ${p.stock}</span>
                    <span><i class="fas fa-layer-group" aria-hidden="true"></i> ${escapeHTML(CATEGORY_LABELS[p.category] || p.category)}</span>
                    <span class="${isWishlisted(p.id) ? 'is-fav' : ''}"><i class="fas fa-heart" aria-hidden="true"></i> ${isWishlisted(p.id) ? 'Di favorit' : 'Belum favorit'}</span>
                </div>
                <div class="detail-price">${formatPrice(p.price)}</div>
                <div class="detail-actions">
                    <div class="qty-picker">
                        <button type="button" onclick="changeDetailQty(-1)" aria-label="Kurangi jumlah">−</button>
                        <span id="detailQtyValue" aria-live="polite">${detailQty}</span>
                        <button type="button" onclick="changeDetailQty(1)" aria-label="Tambah jumlah">+</button>
                    </div>
                    <button type="button" class="btn btn-primary" onclick="addDetailToCart()" ${p.stock <= 0 ? 'disabled' : ''}>
                        <i class="fas fa-shopping-cart" aria-hidden="true"></i> ${p.stock <= 0 ? 'Stok Habis' : 'Tambah ke Keranjang'}
                    </button>
                    <button type="button" class="btn btn-outline detail-fav ${isWishlisted(p.id) ? 'active' : ''}" onclick="toggleWishlist(${p.id})" aria-pressed="${isWishlisted(p.id)}">
                        <i class="fas fa-heart" aria-hidden="true"></i> Favorit
                    </button>
                </div>
                ${isOwner ? `
                    <button type="button" class="btn btn-outline detail-delete" onclick="deleteProduct(${p.id})">
                        <i class="fas fa-trash" aria-hidden="true"></i> Hapus Produk
                    </button>` : ''}
            </div>
        </div>
        <div id="reviewSection" class="review-section-slot" data-product-id="${p.id}"></div>
    `;

    if (typeof loadProductReviews === 'function') {
        loadProductReviews(p.id);
    }
};

const changeDetailQty = (delta) => {
    const p = PRODUCTS.find(item => item.id === detailProductId);
    if (!p) return;

    const next = detailQty + delta;
    if (next < 1) return;
    if (next > p.stock) {
        showToast(`Stok ${p.name} tinggal ${p.stock}`, 'error');
        return;
    }
    detailQty = next;
    const el = document.getElementById('detailQtyValue');
    if (el) el.textContent = detailQty;
};

const addDetailToCart = () => {
    if (!detailProductId) return;
    addToCart(detailProductId, detailQty);
    closeProductDetail();
};

const deleteProduct = async (id) => {
    const p = PRODUCTS.find(item => item.id === id);
    if (!p) return;
    if (!confirm(`Hapus produk "${p.name}"?`)) return;

    try {
        await api('api/products.php?id=' + id, { method: 'DELETE' });

        cart = cart.filter(item => item.id !== id);
        wishlist = wishlist.filter(itemId => itemId !== id);

        saveCart();
        saveWishlist();

        await refreshProducts();
        await refreshProducers();

        closeProductDetail?.();
        updateCartUI();
        updateWishlistUI();
        renderProducts();
        renderProducers();
        updateStatsTargets();
        if (document.getElementById('sellerDashboard')?.classList.contains('active')) {
            renderSellerDashboard();
        }
        showToast(`Produk "${p.name}" dihapus`, 'info');
    } catch (err) {
        showToast(err.message || 'Gagal menghapus produk', 'error');
    }
};

// ---------- RESET FILTERS ----------
const resetFilters = () => {
    currentFilter = 'all';
    searchQuery = '';
    filteredProducer = null;
    dom.searchInput.value = '';
    setActiveFilterTab('all');
    document.querySelector('.back-to-products')?.remove();
    renderProducts();
    showToast('Menampilkan semua produk', 'info');
};

// ---------- TOGGLE FUNCTIONS ----------
const toggleCart = () => {
    if (!dom.cartSidebar) return;
    dom.cartSidebar.classList.toggle('open');
    dom.cartOverlay?.classList.toggle('open');
    const open = dom.cartSidebar.classList.contains('open');
    const anyModal = !!document.querySelector('.modal-overlay.active');
    document.body.style.overflow = (open || anyModal) ? 'hidden' : '';
    dom.cartToggle?.setAttribute('aria-expanded', String(open));
};

const toggleSearch = () => {
    dom.searchBar.classList.toggle('open');
    const open = dom.searchBar.classList.contains('open');
    dom.searchToggle?.setAttribute('aria-expanded', String(open));
    if (open) requestAnimationFrame(() => dom.searchInput.focus());
};
