/* ============================================================
   KueKu - auth.js | Login, register, logout, badge & menu pengguna
   ============================================================ */

// ---------- AUTH ----------
const showLoginModal = () => {
    dom.loginModal?.classList.add('active');
    dom.registerModal?.classList.remove('active');
    if (dom.loginError) dom.loginError.style.display = 'none';
    dom.loginForm?.reset();
    requestAnimationFrame(() => document.getElementById('loginEmail')?.focus({ preventScroll: true }));
};

const closeLoginModal = () => {
    dom.loginModal?.classList.remove('active');
};

const showRegisterForm = () => {
    dom.loginModal?.classList.remove('active');
    dom.registerModal?.classList.add('active');
    if (dom.registerError) dom.registerError.style.display = 'none';
    dom.registerForm?.reset();
    registerRole = null;
    const step1 = document.getElementById('registerStep1');
    const step2 = document.getElementById('registerStep2');
    const producerGroup = document.getElementById('registerProducerGroup');
    if (step1) step1.style.display = '';
    if (step2) step2.style.display = 'none';
    document.querySelectorAll('.role-card').forEach(c => c.classList.remove('active'));
    if (producerGroup) producerGroup.style.display = 'none';
};

const showLoginForm = () => {
    dom.registerModal?.classList.remove('active');
    dom.loginModal?.classList.add('active');
    if (dom.loginError) dom.loginError.style.display = 'none';
    dom.loginForm?.reset();
    requestAnimationFrame(() => document.getElementById('loginEmail')?.focus({ preventScroll: true }));
};

const closeRegisterModal = () => {
    dom.registerModal?.classList.remove('active');
    registerRole = null;
    const step1 = document.getElementById('registerStep1');
    const step2 = document.getElementById('registerStep2');
    if (step1) step1.style.display = '';
    if (step2) step2.style.display = 'none';
    document.querySelectorAll('.role-card').forEach(c => c.classList.remove('active'));
};

const selectRegisterRole = (role) => {
    if (role !== 'buyer' && role !== 'producer') return;
    registerRole = role;
    document.querySelectorAll('.role-card').forEach(c => c.classList.remove('active'));
    document.querySelectorAll('.role-card').forEach((card) => {
        if ((card.getAttribute('onclick') || '').includes(`selectRegisterRole('${role}')`)) {
            card.classList.add('active');
        }
    });

    setTimeout(() => {
        const step1 = document.getElementById('registerStep1');
        const step2 = document.getElementById('registerStep2');
        const badge = document.getElementById('registerRoleBadge');
        const producerGroup = document.getElementById('registerProducerGroup');
        if (step1) step1.style.display = 'none';
        if (step2) step2.style.display = '';

        if (!badge) return;
        if (role === 'buyer') {
            badge.innerHTML = '<i class="fas fa-shopping-cart"></i> Daftar sebagai <strong>Pembeli</strong>';
            badge.className = 'register-role-badge buyer';
            if (producerGroup) producerGroup.style.display = 'none';
        } else {
            badge.innerHTML = '<i class="fas fa-store"></i> Daftar sebagai <strong>Penjual</strong>';
            badge.className = 'register-role-badge producer';
            if (producerGroup) producerGroup.style.display = '';
        }
    }, 200);
};

const backToRoleSelection = () => {
    registerRole = null;
    const step1 = document.getElementById('registerStep1');
    const step2 = document.getElementById('registerStep2');
    if (step1) step1.style.display = '';
    if (step2) step2.style.display = 'none';
    document.querySelectorAll('.role-card').forEach(c => c.classList.remove('active'));
    dom.registerForm?.reset();
    if (dom.registerError) dom.registerError.style.display = 'none';
};

const toggleFieldType = (input, icon) => {
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    if (icon) icon.className = show ? 'fas fa-eye-slash' : 'fas fa-eye';
    input.setAttribute('aria-label', show ? 'Sembunyikan password' : 'Tampilkan password');
};

const togglePasswordVisibility = () => {
    toggleFieldType(
        document.getElementById('loginPassword'),
        document.querySelector('#loginModal .toggle-password i')
    );
};

const toggleRegisterPasswordVisibility = () => {
    toggleFieldType(
        document.getElementById('registerPassword'),
        document.querySelector('#registerModal .toggle-password i')
    );
};

// Login handler (cek ke tabel `users` via API)
dom.loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value.trim();
    const remember = document.getElementById('rememberMe').checked;

    try {
        const data = await api('api/auth.php?action=login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });

        dom.loginError.style.display = 'none';
        currentUser = data.user;

        if (remember) {
            localStorage.setItem(STORAGE_KEYS.remember, JSON.stringify({ email: currentUser.email, name: currentUser.name }));
        }

        closeLoginModal();
        updateUserUI();
        if (currentUser.role === 'admin') {
            try { await refreshVouchers(); } catch (e) { /* abaikan */ }
            if (typeof renderPromoVouchers === 'function') renderPromoVouchers();
        }
        if (document.getElementById('sellerDashBody') && typeof renderSellerDashboard === 'function') {
            renderSellerDashboard();
        }
        showToast(data.message || `Selamat datang, ${currentUser.name}!`, 'success');
    } catch (err) {
        dom.loginError.textContent = err.message || 'Email atau password salah. Silakan coba lagi.';
        dom.loginError.style.display = 'block';
    }
});

// Register handler (simpan ke tabel `users` + buat `producers` bila role producer)
dom.registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('registerName').value.trim();
    const email = document.getElementById('registerEmail').value.trim();
    const password = document.getElementById('registerPassword').value;
    const confirmPassword = document.getElementById('registerConfirmPassword').value;

    if (!registerRole) {
        dom.registerError.textContent = 'Silakan pilih role terlebih dahulu.';
        dom.registerError.style.display = 'block';
        return;
    }

    if (password !== confirmPassword) {
        dom.registerError.textContent = 'Password dan konfirmasi password tidak cocok.';
        dom.registerError.style.display = 'block';
        return;
    }

    const producerName = registerRole === 'producer' ? (document.getElementById('registerProducerName').value.trim() || name) : null;

    try {
        const data = await api('api/auth.php?action=register', {
            method: 'POST',
            body: JSON.stringify({
                name,
                email,
                password,
                role: registerRole,
                producer_name: producerName
            })
        });

        dom.registerError.style.display = 'none';
        currentUser = data.user;
        localStorage.setItem(STORAGE_KEYS.remember, JSON.stringify({ email: currentUser.email, name: currentUser.name }));

        closeRegisterModal();
        updateUserUI();
        if (registerRole === 'producer') {
            await refreshProducers();
            renderProducers();
        }
        if (document.getElementById('sellerDashBody') && typeof renderSellerDashboard === 'function') {
            renderSellerDashboard();
        }
        const roleLabel = registerRole === 'buyer' ? 'Pembeli' : 'Penjual';
        showToast(data.message || `Akun ${roleLabel} berhasil dibuat! Selamat datang, ${name}!`, 'success');
    } catch (err) {
        dom.registerError.textContent = err.message || 'Pendaftaran gagal. Silakan coba lagi.';
        dom.registerError.style.display = 'block';
    }
});

const logout = async () => {
    try { await api('api/auth.php?action=logout', { method: 'POST' }); } catch (e) {}
    currentUser = null;
    Object.keys(VOUCHERS).forEach(k => delete VOUCHERS[k]);
    localStorage.removeItem(STORAGE_KEYS.remember);
    updateUserUI();
    if (typeof renderPromoVouchers === 'function') renderPromoVouchers();
    if (document.getElementById('sellerDashBody') && typeof renderSellerDashboard === 'function') {
        renderSellerDashboard();
    }
    showToast('Anda telah logout', 'info');
};

const updateUserUI = () => {
    let badge = document.querySelector('.user-badge');
    if (!badge) {
        badge = document.createElement('span');
        badge.className = 'user-badge';
        document.querySelector('.header-actions')?.appendChild(badge);
    }

    const cartBtn = document.querySelector('.cart-btn');
    const historyBtn = document.querySelector('.history-btn');

    if (currentUser) {
        const roleLabel = currentUser.role === 'buyer' ? 'Pembeli' : currentUser.role === 'admin' ? 'Admin' : 'Penjual';
        const roleIcon = currentUser.role === 'buyer' ? 'fa-shopping-cart' : currentUser.role === 'admin' ? 'fa-shield-halved' : 'fa-store';
        badge.innerHTML = `
            <button type="button" class="user-badge-inner" onclick="toggleUserMenu()" aria-haspopup="true" aria-expanded="false" aria-label="Menu akun">
                <i class="fas fa-circle-user" aria-hidden="true"></i>
                <span class="user-badge-name">${escapeHTML(currentUser.name)}</span>
                <span class="user-role-tag"><i class="fas ${roleIcon}" aria-hidden="true"></i> ${roleLabel}</span>
                <i class="fas fa-chevron-down user-badge-caret" aria-hidden="true"></i>
            </button>
        `;

        if (cartBtn) cartBtn.style.display = '';
        if (historyBtn) historyBtn.style.display = '';

        const uploadBtn = document.querySelector('.upload-btn');
        if (uploadBtn) uploadBtn.style.display = currentUser.role === 'producer' ? '' : 'none';

        let menu = document.querySelector('.user-menu-dropdown');
        if (!menu) {
            menu = document.createElement('div');
            menu.className = 'user-menu-dropdown';
            document.body.appendChild(menu);
        }

        let menuHtml = '';
        if (currentUser.role === 'producer' || currentUser.role === 'admin') {
            menuHtml += `
                <button class="user-menu-item" onclick="openSellerDashboard()">
                    <i class="fas fa-chart-line"></i> Dashboard Penjual
                </button>
                <button class="user-menu-item" onclick="openUploadModal()">
                    <i class="fas fa-cloud-arrow-up"></i> Upload Produk
                </button>`;
        }
        menuHtml += `
            <button class="user-menu-item" onclick="viewOrderHistory()">
                <i class="fas fa-clock-rotate-left"></i> Riwayat Pesanan
            </button>
            <button class="user-menu-item" onclick="window.location.href='panduan.html'">
                <i class="fas fa-circle-question"></i> Panduan &amp; FAQ
            </button>
            <button class="user-menu-item danger" onclick="logout()">
                <i class="fas fa-right-from-bracket"></i> Logout
            </button>`;
        menu.innerHTML = menuHtml;
    } else {
        badge.innerHTML = `
            <button class="btn btn-sm masuk-btn" onclick="showLoginModal()">
                <i class="fas fa-user"></i> Masuk
            </button>
        `;

        if (historyBtn) historyBtn.style.display = 'none';

        const uploadBtn = document.querySelector('.upload-btn');
        if (uploadBtn) uploadBtn.style.display = 'none';

        const menu = document.querySelector('.user-menu-dropdown');
        if (menu) menu.remove();
        userMenuOpen = false;
    }

    // Segarkan badge notifikasi rating (bila modul notifikasi tersedia).
    if (typeof window.updateReviewBadge === 'function') {
        window.updateReviewBadge({ notify: false });
    }

    // Segarkan form ulasan bila detail produk sedang terbuka (login/logout).
    if (typeof detailProductId !== 'undefined' && detailProductId
        && document.getElementById('productDetailModal')?.classList.contains('active')
        && typeof loadProductReviews === 'function') {
        loadProductReviews(detailProductId);
    }
};

// Toggle user menu
let userMenuOpen = false;

const closeUserMenu = () => {
    const menu = document.querySelector('.user-menu-dropdown');
    if (menu) menu.style.display = 'none';
    document.querySelector('.user-badge-inner')?.setAttribute('aria-expanded', 'false');
    userMenuOpen = false;
};

const toggleUserMenu = () => {
    const menu = document.querySelector('.user-menu-dropdown');
    if (!menu) return;
    // Baca status dari DOM, bukan hanya variabel, supaya tetap sinkron
    // saat menu ditutup lewat tombol Escape.
    const willOpen = !(userMenuOpen && menu.style.display === 'block');
    userMenuOpen = willOpen;
    menu.style.display = willOpen ? 'block' : 'none';
    document.querySelector('.user-badge-inner')?.setAttribute('aria-expanded', String(willOpen));
};

document.addEventListener('click', (e) => {
    const menu = document.querySelector('.user-menu-dropdown');
    const badge = document.querySelector('.user-badge-inner');
    if (menu && badge && !menu.contains(e.target) && !badge.contains(e.target)) {
        closeUserMenu();
    }
});

window.closeUserMenu = closeUserMenu;
