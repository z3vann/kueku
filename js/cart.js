/* ============================================================
   KueKu - cart.js | Keranjang belanja & daftar favorit
   ============================================================ */


// ---------- WISHLIST ----------
const isWishlisted = (id) => wishlist.includes(id);

const toggleWishlist = (id) => {
    const product = PRODUCTS.find(p => p.id === id);
    if (!product) return;

    const index = wishlist.indexOf(id);
    if (index === -1) {
        wishlist.push(id);
        showToast(`${product.name} ditambahkan ke Favorit`, 'success');
    } else {
        wishlist.splice(index, 1);
        showToast(`${product.name} dihapus dari Favorit`, 'info');
    }

    saveWishlist();
    updateWishlistUI();
    renderProducts();
    if (detailProductId === id) renderProductDetail(id);
};

const updateWishlistUI = () => {
    if (dom.wishlistCount) dom.wishlistCount.textContent = wishlist.length;
};

const showWishlist = () => {
    currentFilter = 'favorit';
    filteredProducer = null;
    searchQuery = '';
    if (dom.searchInput) dom.searchInput.value = '';
    setActiveFilterTab('favorit');
    renderProducts();
    dom.productsSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

// ---------- CART ----------
const addToCart = (id, qty = 1) => {
    const product = PRODUCTS.find(p => p.id === id);
    if (!product) return;
    if (product.stock <= 0) {
        showToast('Maaf, stok produk habis', 'error');
        return;
    }

    const existing = cart.find(item => item.id === id);
    const inCart = existing ? existing.quantity : 0;
    const room = Math.max(0, product.stock - inCart);
    const added = Math.min(Math.max(1, Math.floor(qty) || 1), room);

    if (added <= 0) {
        showToast(`Stok ${product.name} tinggal ${product.stock}`, 'error');
        return;
    }

    if (existing) existing.quantity = inCart + added;
    else cart.push({ ...product, quantity: added });

    updateCartUI();

    if (inCart + added >= product.stock) {
        showToast(`${product.name} ditambahkan · stok tinggal ${product.stock}`, 'info');
    } else {
        showToast(`${product.name} ditambahkan ke keranjang!`, 'success');
    }
};

const removeFromCart = (id) => {
    const removed = cart.find(item => item.id === id);
    cart = cart.filter(item => item.id !== id);
    updateCartUI();
    if (removed) showToast(`${removed.name} dihapus dari keranjang`, 'info');
};

const updateQuantity = (id, change) => {
    const item = cart.find(i => i.id === id);
    if (!item) return;

    const product = PRODUCTS.find(p => p.id === id);
    const maxStock = product ? Math.max(0, product.stock) : item.quantity + change;
    const next = item.quantity + change;

    if (next > maxStock) {
        showToast(`Stok ${item.name} tinggal ${maxStock}`, 'error');
    }

    const clamped = Math.max(0, Math.min(next, maxStock));
    if (clamped <= 0) {
        removeFromCart(id);
        return;
    }

    item.quantity = clamped;
    updateCartUI();
};

const updateCartUI = () => {
    saveCart();

    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
    const totalPrice = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

    if (dom.cartCount) dom.cartCount.textContent = totalItems;
    if (dom.cartTotal) dom.cartTotal.textContent = formatPrice(totalPrice);

    if (dom.cartShippingHint) {
        const shippingGroups = new Map();
        cart.forEach(item => {
            const key = item.producer_id !== null && item.producer_id !== undefined
                ? `p${item.producer_id}`
                : `n-${item.producer || 'tanpa-toko'}`;
            const group = shippingGroups.get(key) || { items: 0 };
            group.items += item.quantity;
            shippingGroups.set(key, group);
        });

        const groups = [...shippingGroups.values()];
        const freeGroups = groups.filter(group => group.items >= 3).length;
        const remainingGroups = groups.length - freeGroups;

        if (groups.length && remainingGroups === 0) {
            dom.cartShippingHint.className = 'cart-shipping-hint free';
            dom.cartShippingHint.innerHTML = '<i class="fas fa-circle-check"></i> Gratis ongkir aktif untuk semua toko di keranjangmu!';
        } else if (groups.length) {
            dom.cartShippingHint.className = 'cart-shipping-hint';
            dom.cartShippingHint.innerHTML = `<i class="fas fa-truck"></i> Gratis ongkir per toko · ${freeGroups}/${groups.length} toko sudah gratis, ${remainingGroups} toko perlu min. 3 item`;
        } else {
            dom.cartShippingHint.className = 'cart-shipping-hint';
            dom.cartShippingHint.innerHTML = '<i class="fas fa-truck"></i> Gratis ongkir per toko untuk minimal 3 item dari toko yang sama';
        }
    }

    if (!cart.length) {
        if (!dom.cartItems) return;
        dom.cartItems.innerHTML = `
            <div class="empty-cart">
                <i class="fas fa-shopping-basket"></i>
                <p>Keranjangmu masih kosong</p>
                <span>Yuk, pilih kue tradisional favoritmu!</span>
            </div>`;
        return;
    }

    if (!dom.cartItems) return;
    dom.cartItems.innerHTML = cart.map(item => `
        <div class="cart-item">
            <div class="cart-item-info">
                <span class="cart-item-icon" aria-hidden="true">${imgTag(item.image, item.name, 'cart-photo')}</span>
                <div>
                    <h4>${escapeHTML(item.name)}</h4>
                    <span class="cart-item-price">${formatPrice(item.price)}</span>
                </div>
            </div>
            <div class="cart-item-actions">
                <button type="button" class="qty-btn" onclick="updateQuantity(${item.id}, -1)" aria-label="Kurangi jumlah ${escapeHTML(item.name)}">-</button>
                <span class="qty-number" aria-label="Jumlah">${item.quantity}</span>
                <button type="button" class="qty-btn" onclick="updateQuantity(${item.id}, 1)" aria-label="Tambah jumlah ${escapeHTML(item.name)}">+</button>
                <button type="button" class="remove-btn" onclick="removeFromCart(${item.id})" aria-label="Hapus ${escapeHTML(item.name)} dari keranjang">
                    <i class="fas fa-trash" aria-hidden="true"></i>
                </button>
            </div>
        </div>
    `).join('');
};
