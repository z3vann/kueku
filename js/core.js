/* ============================================================
   KueKu - core.js | State, penyimpanan lokal, helper API, referensi DOM,
   utilitas, refresh data, status database & manajemen fokus modal
   ============================================================ */

// ---------- DATA (diisi dari API PHP / MySQL) ----------
const PRODUCTS = [];
const PRODUCERS = [];

// Pesan koneksi yang manusiawi (bahasa Indonesia), bukan "Failed to fetch"
const connectionErrorMessage = () => {
    if (location.protocol === 'file:') {
        return 'Halaman dibuka langsung dari file. Jalankan lewat server, misalnya buka http://localhost/kueku';
    }
    return 'Koneksi ke server terputus. Pastikan Apache/Laragon sudah menyala, lalu klik "Coba Lagi".';
};

// Helper fetch API → otomatis parsing JSON & lempar error
const api = async (url, options = {}) => {
    let res;
    try {
        res = await fetch(url, {
            headers: { 'Content-Type': 'application/json' },
            ...options
        });
    } catch (e) {
        throw new Error(connectionErrorMessage());
    }
    const data = await res.json().catch(() => ({ ok: false, error: 'Respons server tidak valid' }));
    if (!res.ok || data.ok === false) throw new Error(data.error || 'Terjadi kesalahan pada server');
    return data;
};

const applyProducts = (list) => {
    PRODUCTS.length = 0;
    list.forEach(p => PRODUCTS.push({
        id: parseInt(p.id, 10),
        name: p.name,
        category: p.category,
        producer: p.producer || '',
        producer_id: p.producer_id !== null && p.producer_id !== undefined && p.producer_id !== ''
            ? parseInt(p.producer_id, 10)
            : null,
        price: parseInt(p.price, 10),
        rating: parseFloat(p.rating) || 0,
        reviews: parseInt(p.reviews, 10) || 0,
        stock: parseInt(p.stock, 10) || 0,
        sold: parseInt(p.sold, 10) || 0,
        image: p.image || 'img/products/kue-lapis.jpg',
        badge: p.badge || null,
        description: p.description || ''
    }));
};

const applyProducers = (list) => {
    PRODUCERS.length = 0;
    list.forEach(p => PRODUCERS.push({
        id: parseInt(p.id, 10),
        name: p.name,
        specialty: p.specialty || '',
        location: p.location || '',
        image: p.image || 'img/producers/default.svg',
        rating: parseFloat(p.rating) || 0,
        products: parseInt(p.product_count, 10) || 0,
        since: p.since ? String(p.since) : '-'
    }));
};

const refreshProducts = async () => {
    const data = await api('api/products.php');
    applyProducts(data.products || []);
};

const refreshProducers = async () => {
    const data = await api('api/producers.php');
    applyProducers(data.producers || []);
};

// Ambil voucher aktif dari tabel `vouchers`
const refreshVouchers = async () => {
    const data = await api('api/vouchers.php');
    Object.keys(VOUCHERS).forEach(k => delete VOUCHERS[k]);
    (data.vouchers || []).forEach(v => {
        VOUCHERS[v.code] = {
            type: v.type,
            value: parseInt(v.value, 10) || 0,
            min: parseInt(v.min_spend, 10) || 0,
            label: v.label || v.code
        };
    });
};

// Pulihkan sesi login dari PHP session (tetap login setelah reload)
const restoreSession = async () => {
    try {
        const data = await api('api/auth.php?action=session');
        currentUser = data.user || null;
    } catch (e) {
        currentUser = null;
    }
    updateUserUI();
};

const CATEGORY_LABELS = { basah: 'Kue Basah', kering: 'Kue Kering', goreng: 'Kue Goreng' };

// ---------- STATE ----------
let cart = [];
let wishlist = [];
let currentFilter = 'all';
let currentSort = 'default';
let searchQuery = '';
let filteredProducer = null;
let currentUser = null;
let orderHistory = [];
let nextOrderId = 1001;

// ---------- STORAGE (hanya cart & wishlist yang disimpan di browser) ----------
const STORAGE_KEYS = {
    cart: 'kueku_cart',
    wishlist: 'kueku_wishlist',
    remember: 'kueku_user'
};

const saveJSON = (key, data) => {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch (e) {}
};

const loadJSON = (key, fallback = null) => {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
};

const saveCart = () => saveJSON(STORAGE_KEYS.cart, cart);
const saveWishlist = () => saveJSON(STORAGE_KEYS.wishlist, wishlist);
// ---------- DOM REFS ----------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

const dom = {
    productsGrid: $('#productsGrid'),
    producersGrid: $('#producersGrid'),
    filterTabs: $$('.filter-tab'),
    sortSelect: $('#sortSelect'),
    resultCount: $('#resultCount'),
    searchInput: $('#searchInput'),
    searchBtn: $('#searchBtn'),
    searchToggle: $('#searchToggle'),
    searchBar: $('#searchBar'),
    cartToggle: $('#cartToggle'),
    wishlistToggle: $('#wishlistToggle'),
    wishlistCount: $('#wishlistCount'),
    cartSidebar: $('#cartSidebar'),
    cartOverlay: $('#cartOverlay'),
    closeCart: $('#closeCart'),
    cartItems: $('#cartItems'),
    cartTotal: $('#cartTotal'),
    cartCount: $('#cartCount'),
    checkoutBtn: $('#checkoutBtn'),
    cartShippingHint: $('#cartShippingHint'),
    recommendRefreshBtn: $('#recommendRefreshBtn'),
    scrollProgressBar: $('#scrollProgressBar'),
    backToTop: $('#backToTop'),
    mobileToggle: $('#mobileToggle'),
    navMenu: $('#navMenu'),
    toast: $('#toast'),
    productsSection: $('#products'),
    header: $('#header'),
    loginModal: $('#loginModal'),
    registerModal: $('#registerModal'),
    loginForm: $('#loginForm'),
    registerForm: $('#registerForm'),
    loginError: $('#loginError'),
    registerError: $('#registerError')
};

// ---------- UTILITIES ----------
const formatPrice = (price) => 
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(price);

const escapeHTML = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// Tag <img> untuk foto produk/produser.
// Path tidak valid (emoji sisa data lama, kosong) → monogram inisial, bukan gambar rusak.
const monogramHTML = (label, className = '') => {
    const initials = String(label || 'KK')
        .split(/\s+/).filter(Boolean).slice(0, 2)
        .map(w => w[0].toUpperCase()).join('');
    const safe = escapeHTML(initials || 'KK');
    const safeLabel = escapeHTML(label || 'Foto');
    const cls = className ? `${className} monogram-avatar` : 'monogram-avatar';
    return `<span class="${cls}" role="img" aria-label="${safeLabel}">${safe}</span>`;
};

const imgTag = (src, alt, className = '') => {
    const raw = String(src || '').trim();
    if (!/^(https?:\/\/|img\/)/i.test(raw)) return monogramHTML(alt, className);
    const safeSrc = escapeHTML(raw);
    const safeAlt = escapeHTML(alt || 'Foto');
    const cls = className ? ` class="${className}"` : '';
    return `<img${cls} src="${safeSrc}" alt="${safeAlt}" loading="lazy" onerror="this.onerror=null;this.src='img/products/kue-lapis.jpg'" />`;
};

let toastTimeout = null;
const showToast = (message, type = 'success') => {
    dom.toast.textContent = message;
    dom.toast.className = `toast show ${type}`;
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => dom.toast.classList.remove('show'), 3000);
};

const getProductCount = (producer) => 
    PRODUCTS.filter(p => p.producer === producer).length;

const getNextProductId = () => 
    PRODUCTS.length ? Math.max(...PRODUCTS.map(p => p.id)) + 1 : 100;

// ---------- FILTER TABS (class + aria-pressed selalu sinkron) ----------
const setActiveFilterTab = (category) => {
    dom.filterTabs.forEach(tab => {
        const on = tab.dataset.filter === category;
        tab.classList.toggle('active', on);
        tab.setAttribute('aria-pressed', String(on));
    });
};

// ---------- FOKUS & TRAP MODAL (aksesibilitas) ----------
const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Lapisan paling atas: modal aktif terakhir, atau keranjang belanja
const getActiveLayer = () => {
    const overlays = [...document.querySelectorAll('.modal-overlay.active')];
    if (overlays.length) {
        const top = overlays[overlays.length - 1];
        return top.querySelector('.modal-content') || top;
    }
    if (dom.cartSidebar && dom.cartSidebar.classList.contains('open')) return dom.cartSidebar;
    return null;
};

const dialogFocusStack = [];

const focusLayer = (layer) => {
    if (!layer) return;
    if (!layer.hasAttribute('tabindex')) layer.setAttribute('tabindex', '-1');
    try { layer.focus({ preventScroll: true }); } catch (e) { layer.focus(); }
};

const rememberFocus = () => {
    const active = document.activeElement;
    dialogFocusStack.push(active && active !== document.body ? active : null);
};

const restoreFocus = () => {
    let prev = null;
    while (dialogFocusStack.length) {
        const cand = dialogFocusStack.pop();
        if (cand && cand.isConnected) { prev = cand; break; }
    }
    if (prev) {
        try { prev.focus({ preventScroll: true }); } catch (e) { prev.focus(); }
    }
};

// Pantau perubahan class .active / .open pada modal & keranjang
const layerObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
        if (m.type !== 'attributes' || m.attributeName !== 'class') continue;
        const el = m.target;
        if (!(el instanceof Element)) continue;
        const isLayer = el.classList.contains('modal-overlay') || el === dom.cartSidebar;
        if (!isLayer) continue;

        const nowOpen = el.classList.contains('active') || el.classList.contains('open');
        const before = (m.oldValue || '').split(/\s+/);
        const wasOpen = before.includes('active') || before.includes('open');
        if (nowOpen === wasOpen) continue;

        if (nowOpen) {
            rememberFocus();
            requestAnimationFrame(() => focusLayer(getActiveLayer()));
        } else if (!document.querySelector('.modal-overlay.active') && !(dom.cartSidebar && dom.cartSidebar.classList.contains('open'))) {
            restoreFocus();
        }
    }
});
layerObserver.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });

// Tab terkunci di dalam lapisan teratas selama modal/keranjang terbuka
document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const layer = getActiveLayer();
    if (!layer) return;

    const items = [...layer.querySelectorAll(FOCUSABLE_SELECTOR)]
        .filter(el => el.offsetParent !== null || el.getClientRects().length > 0);

    if (!items.length) {
        e.preventDefault();
        focusLayer(layer);
        return;
    }

    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (!layer.contains(active)) {
        e.preventDefault();
        focusLayer(e.shiftKey ? last : first);
    } else if (e.shiftKey && active === first) {
        e.preventDefault();
        focusLayer(last);
    } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        focusLayer(first);
    }
});


