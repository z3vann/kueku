/* ============================================================
   KueKu - app.js | Bootstrap data, event, scroll, animasi & inisialisasi
   ============================================================ */


// ---------- STATS ----------
const updateStatsTargets = () => {};

// ---------- NAV ACTIVE ----------
let navTimeout = null;
const updateActiveNav = () => {
    if (navTimeout) cancelAnimationFrame(navTimeout);
    navTimeout = requestAnimationFrame(() => {
        const sections = ['home', 'products', 'promo', 'producers', 'testimoni', 'contact'];
        const headerHeight = dom.header?.offsetHeight || 70;
        const scrollPos = window.scrollY + headerHeight + 20;
        
        let current = '';
        for (let i = sections.length - 1; i >= 0; i--) {
            const el = document.getElementById(sections[i]);
            if (el && scrollPos >= el.offsetTop - 10) { current = sections[i]; break; }
        }
        
        document.querySelectorAll('.nav-menu a').forEach(link => {
            const href = link.getAttribute('href') || '';
            // Hanya tautan anchor di halaman ini yang di-scroll-spy.
            // Tautan antarhalaman (index.html, panduan.html) dibiarkan,
            // termasuk aria-current="page" milik halaman aktif.
            if (!href.startsWith('#')) return;
            const id = href.substring(1);
            const on = id === current;
            link.classList.toggle('active', on);
            if (on) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
        });
    });
};

// ---------- SCROLL EFFECTS ----------
const handleScrollEffects = () => {
    const y = window.scrollY || document.documentElement.scrollTop;
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? Math.min(100, (y / scrollable) * 100) : 0;

    if (dom.scrollProgressBar) dom.scrollProgressBar.style.width = `${progress}%`;
    dom.header?.classList.toggle('scrolled', y > 12);
    dom.backToTop?.classList.toggle('visible', y > 500);
};

// Reveal scroll dimatikan — konten tampil langsung
const initReveal = () => {};

// ---------- INIT ----------
let initialized = false;

// Ambil SEMUA data dari database MySQL lewat API, lalu render
const bootstrap = async () => {
    const grid = document.getElementById('productsGrid');
    if (grid && !grid.children.length) grid.innerHTML = skeletonGridHTML(6);

    try {
        await restoreSession();
        await Promise.all([
            refreshProducts(),
            refreshProducers(),
            refreshVouchers().catch(() => { /* voucher publik boleh kosong */ })
        ]);
    } catch (err) {
        console.error('Gagal memuat data:', err);
        const viaFile = location.protocol === 'file:';
        if (grid) {
            grid.innerHTML = `
                <div class="empty-state db-error" role="alert">
                    <div class="empty-icon"><i class="fas fa-plug-circle-xmark"></i></div>
                    <h3 class="empty-title">${viaFile ? 'Halaman belum dijalankan lewat server' : 'Koneksi ke server gagal'}</h3>
                    <p class="empty-desc">${escapeHTML(err.message || connectionErrorMessage())}</p>
                    <div class="empty-actions">
                        <button type="button" class="btn btn-primary" onclick="retryBootstrap()">
                            <i class="fas fa-rotate-right" aria-hidden="true"></i> Coba Lagi
                        </button>
                    </div>
                    <p class="empty-note"><i class="fas fa-circle-info" aria-hidden="true"></i> ${viaFile
                        ? 'Buka program lewat alamat <strong>http://localhost/kueku</strong> (bukan klik dua kali <strong>index.html</strong>).'
                        : 'Pastikan Apache &amp; MySQL Laragon sudah menyala &amp; database <strong>kueku</strong> sudah di-import di phpMyAdmin.'}</p>
                </div>`;
        }
        const sellerBody = document.getElementById('sellerDashBody');
        if (sellerBody) {
            sellerBody.innerHTML = `
                <section class="dash-error" role="alert" aria-labelledby="dashErrorTitle">
                    <span class="dash-error-icon" aria-hidden="true"><i class="fas fa-plug-circle-xmark"></i></span>
                    <div class="dash-error-content">
                        <h2 id="dashErrorTitle">${viaFile ? 'Dashboard perlu dijalankan lewat server' : 'Dashboard belum dapat dimuat'}</h2>
                        <p>${viaFile
                            ? 'Buka dashboard melalui alamat server, misalnya <strong>http://localhost/kueku/dashboard.html</strong>, bukan dengan membuka file HTML secara langsung.'
                            : escapeHTML(err.message || connectionErrorMessage())}</p>
                        ${viaFile
                            ? '<p class="dash-error-note">Pastikan Apache/Laragon dan MySQL aktif serta database <strong>kueku</strong> sudah diimpor.</p>'
                            : ''}
                        <button type="button" class="btn btn-primary" onclick="retryBootstrap()">
                            <i class="fas fa-rotate-right" aria-hidden="true"></i> Coba Lagi
                        </button>
                    </div>
                </section>`;
            sellerBody.setAttribute('aria-busy', 'false');
        }
        document.getElementById('recommendBlock')?.style.setProperty('display', 'none');
        return false;
    }

    loadLocalState();
    updateStatsTargets();
    renderProducts();
    renderProducers();
    updateCartUI();
    updateWishlistUI();
    renderVoucherHint();
    if (typeof renderPromoVouchers === 'function') renderPromoVouchers();
    if (document.getElementById('sellerDashBody') && typeof renderSellerDashboard === 'function') {
        renderSellerDashboard();
    }
    console.log(`KueKu siap · ${PRODUCTS.length} produk · ${PRODUCERS.length} produser · ${Object.keys(VOUCHERS).length} voucher`);
    return true;
};

const retryBootstrap = async () => {
    const ok = await bootstrap();
    if (ok) showToast('Data berhasil dimuat dari database', 'success');
};
window.retryBootstrap = retryBootstrap;

// Skeleton kartu saat menunggu respons database
const skeletonCardHTML = () => `
    <div class="product-card skeleton-card" aria-hidden="true">
        <div class="skeleton skeleton-img"></div>
        <div class="product-info">
            <div class="skeleton skeleton-line w60"></div>
            <div class="skeleton skeleton-line w80"></div>
            <div class="skeleton skeleton-line w40"></div>
            <div class="skeleton skeleton-line w70"></div>
        </div>
    </div>`;

const skeletonGridHTML = (n = 6) => Array.from({ length: n }, skeletonCardHTML).join('');

// Hanya state lokal (keranjang & favorit) — data produk selalu dari database
const loadLocalState = () => {
    const freshProducts = PRODUCTS.slice();

    cart = (loadJSON(STORAGE_KEYS.cart, []) || []).map(item => {
        const product = freshProducts.find(p => p.id === item.id);
        // Produk yang sudah habis / dihapus dibuang dari keranjang,
        // dan jumlah lama dipangkas ke stok terkini.
        if (!product || product.stock <= 0) return null;
        return {
            ...product,
            quantity: Math.max(1, Math.min(item.quantity || 1, product.stock))
        };
    }).filter(Boolean);
    saveCart();

    const savedWishlist = loadJSON(STORAGE_KEYS.wishlist, []) || [];
    wishlist = savedWishlist.filter(id => freshProducts.some(p => p.id === id));
    saveWishlist();
};

const init = () => {
    if (initialized) return;
    initialized = true;

    // Tampilkan skeleton dulu, muat data dari database di belakang
    if (dom.productsGrid) dom.productsGrid.innerHTML = skeletonGridHTML(6);
    if (dom.producersGrid) {
        dom.producersGrid.innerHTML = Array.from({ length: 4 }, () => `
        <div class="producer-card skeleton-card" aria-hidden="true">
            <div class="skeleton skeleton-avatar"></div>
            <div class="skeleton skeleton-line w70"></div>
            <div class="skeleton skeleton-line w90"></div>
            <div class="skeleton skeleton-line w50"></div>
        </div>`).join('');
    }
    bootstrap().then(() => {
        updateUserUI();
        if (typeof initReviewNotifications === 'function') initReviewNotifications();
    });

    // UI lokal (badge keranjang/favorit) langsung, render produk menunggu data
    updateCartUI();
    updateWishlistUI();
    updateUserUI();

    dom.filterTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            setActiveFilterTab(tab.dataset.filter);
            currentFilter = tab.dataset.filter;
            searchQuery = '';
            if (dom.searchInput) dom.searchInput.value = '';
            renderProducts();
        });
    });

    // Pengurutan produk (algoritma pengurutan dipilih di sortProducts)
    dom.sortSelect?.addEventListener('change', () => {
        currentSort = dom.sortSelect.value;
        renderProducts();
    });

    document.getElementById('voucherInput')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            applyVoucher();
        }
    });

    dom.recommendRefreshBtn?.addEventListener('click', refreshRecommendations);
    dom.backToTop?.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Live search dengan debounce (algoritma pencarian linear)
    let searchDebounce = null;
    let wasEmptyResult = false;
    const runSearch = (explicit = false) => {
        if (!dom.searchInput) return;
        searchQuery = dom.searchInput.value;
        renderProducts();

        const hasQuery = !!searchQuery.trim();
        const empty = hasQuery && !linearSearch([...PRODUCTS], searchQuery).length;

        if (explicit && empty) {
            showToast(`Barang "${searchQuery.trim()}" tidak ditemukan`, 'error');
            dom.productsSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (empty && !wasEmptyResult) {
            dom.productsSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        wasEmptyResult = empty;
    };

    dom.searchBtn?.addEventListener('click', () => runSearch(true));
    dom.searchInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            clearTimeout(searchDebounce);
            runSearch(true);
        }
    });
    dom.searchInput?.addEventListener('input', () => {
        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => runSearch(false), 300);
    });

    dom.searchToggle?.addEventListener('click', toggleSearch);
    dom.wishlistToggle?.addEventListener('click', showWishlist);
    dom.cartToggle?.addEventListener('click', toggleCart);
    dom.closeCart?.addEventListener('click', toggleCart);
    dom.cartOverlay?.addEventListener('click', toggleCart);
    dom.mobileToggle?.addEventListener('click', () => {
        if (!dom.navMenu || !dom.mobileToggle) return;
        const open = dom.navMenu.classList.toggle('open');
        dom.mobileToggle.setAttribute('aria-expanded', String(open));
    });

    dom.checkoutBtn?.addEventListener('click', processCheckout);

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'k' && dom.searchInput) {
            e.preventDefault();
            toggleSearch();
        }
        if (e.key === 'Escape') {
            if (dom.navMenu?.classList.contains('open')) {
                dom.navMenu.classList.remove('open');
                dom.mobileToggle?.setAttribute('aria-expanded', 'false');
            }
            if (typeof closeUserMenu === 'function') closeUserMenu();
            if (dom.cartSidebar?.classList.contains('open')) toggleCart();
            if (dom.searchBar?.classList.contains('open')) toggleSearch();
            if (dom.loginModal?.classList.contains('active')) closeLoginModal();
            if (dom.registerModal?.classList.contains('active')) closeRegisterModal();
            if (document.getElementById('paymentModal')?.classList.contains('active')) closePaymentModal();
            if (document.getElementById('productDetailModal')?.classList.contains('active')) closeProductDetail();
            if (document.getElementById('helpModal')?.classList.contains('active')) closeHelp();
            if (typeof closeRefundModal === 'function') closeRefundModal();
            if (typeof closeRefundReviewModal === 'function') closeRefundReviewModal();
            document.getElementById('rewardModal')?.remove();
            document.getElementById('standaloneReviewModal')?.remove();
            if (typeof closeReviewPhoto === 'function') closeReviewPhoto();
            if (typeof closeHistoryModal === 'function') closeHistoryModal();
            if (typeof closeUploadModal === 'function') closeUploadModal();
        }
    });

    // Scroll di-throttle dengan requestAnimationFrame supaya tidak patah-patah
    let scrollRafPending = false;
    window.addEventListener('scroll', () => {
        if (scrollRafPending) return;
        scrollRafPending = true;
        requestAnimationFrame(() => {
            updateActiveNav();
            handleScrollEffects();
            scrollRafPending = false;
        });
    }, { passive: true });
    window.addEventListener('load', () => setTimeout(() => {
        updateActiveNav();
        handleScrollEffects();
    }, 100));
    handleScrollEffects();

    renderRecommendations();
    initReveal();

    document.querySelectorAll('a[href^="#"]:not(.skip-link)').forEach(link => {
        const href = link.getAttribute('href');
        if (!href || href === '#') {
            link.addEventListener('click', (e) => e.preventDefault());
            return;
        }
        link.addEventListener('click', (e) => {
            const target = document.querySelector(href);
            if (target) {
                e.preventDefault();
                const offset = dom.header?.offsetHeight || 70;
                window.scrollTo({ top: target.offsetTop - offset - 10, behavior: 'smooth' });
                dom.navMenu?.classList.remove('open');
                dom.mobileToggle?.setAttribute('aria-expanded', 'false');
                setTimeout(updateActiveNav, 50);
            }
        });
    });

    // Skip link: pindahkan fokus keyboard ke konten utama
    document.querySelector('.skip-link')?.addEventListener('click', (e) => {
        e.preventDefault();
        const main = document.getElementById('main');
        if (main) {
            main.focus({ preventScroll: true });
            main.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    });

    window.addToCart = addToCart;
    window.removeFromCart = removeFromCart;
    window.updateQuantity = updateQuantity;
    window.resetFilters = resetFilters;
    window.showLoginModal = showLoginModal;
    window.closeLoginModal = closeLoginModal;
    window.showRegisterForm = showRegisterForm;
    window.showLoginForm = showLoginForm;
    window.closeRegisterModal = closeRegisterModal;
    window.logout = logout;
    window.toggleUserMenu = toggleUserMenu;
    window.togglePasswordVisibility = togglePasswordVisibility;
    window.toggleRegisterPasswordVisibility = toggleRegisterPasswordVisibility;
    window.openUploadModal = openUploadModal;
    window.closeUploadModal = closeUploadModal;
    window.viewOrderHistory = viewOrderHistory;
    window.closeHistoryModal = closeHistoryModal;
    window.selectPaymentMethod = selectPaymentMethod;
    window.confirmPayment = confirmPayment;
    window.closePaymentModal = closePaymentModal;
    window.copyPaymentNumber = copyPaymentNumber;
    window.selectRegisterRole = selectRegisterRole;
    window.backToRoleSelection = backToRoleSelection;
    window.openProductDetail = openProductDetail;
    window.closeProductDetail = closeProductDetail;
    window.changeDetailQty = changeDetailQty;
    window.addDetailToCart = addDetailToCart;
    window.deleteProduct = deleteProduct;
    window.toggleWishlist = toggleWishlist;
    window.showWishlist = showWishlist;
    window.applyVoucher = applyVoucher;
    window.removeVoucher = removeVoucher;
    window.quickFilter = quickFilter;
    window.refreshRecommendations = refreshRecommendations;
    window.scrollToRecommend = scrollToRecommend;
    window.openHelp = openHelp;
    window.closeHelp = closeHelp;
    window.startProducerRegister = startProducerRegister;

    // Tab bantuan di help modal
    document.querySelectorAll('.help-tab').forEach(tab => {
        tab.addEventListener('click', () => showHelpTopic(tab.dataset.help));
    });

    // Akses internal untuk debugging / pengujian algoritma
    window.KueKu = {
        products: PRODUCTS,
        producers: PRODUCERS,
        orders: orderHistory,
        algorithms: {
            linearSearch, binarySearch, binarySearchByName,
            bubbleSort, insertionSort, selectionSort, mergeSort, quickSort,
            normalizeText, tokenize, rankRecommendations
        },
        search: linearSearch,
        sort: sortProducts,
        recommend: getRecommendations,
        sortAlgorithmName,
        sortAlgorithmInfo,
        syncOrderStatuses,
        getState: () => ({
            cart: cart.map(i => ({ id: i.id, quantity: i.quantity })),
            wishlist: [...wishlist],
            orders: orderHistory.length,
            user: currentUser ? currentUser.name : null,
            filter: currentFilter,
            sort: currentSort,
            query: searchQuery
        })
    };

    const headerActions = document.querySelector('.header-actions');
    if (headerActions && !headerActions.querySelector('.history-btn')) {
        const historyBtn = document.createElement('button');
        historyBtn.type = 'button';
        historyBtn.className = 'icon-btn history-btn';
        historyBtn.innerHTML = '<i class="fas fa-clock" aria-hidden="true"></i>';
        historyBtn.title = 'Riwayat Pesanan';
        historyBtn.setAttribute('aria-label', 'Lihat riwayat pesanan');
        historyBtn.addEventListener('click', viewOrderHistory);
        const cartBtn = headerActions.querySelector('.cart-btn');
        if (cartBtn) headerActions.insertBefore(historyBtn, cartBtn);
        else headerActions.appendChild(historyBtn);
    }

    // Segarkan riwayat (status dihitung server) selama modal terbuka
    setInterval(() => {
        if (document.getElementById('historyModal') && currentUser) viewOrderHistory();
    }, 10000);

    console.log('KueKu: Ctrl+K untuk mencari · klik "Masuk" untuk login');
};

document.addEventListener('DOMContentLoaded', init);
