/* ============================================================
   KueKu - help.js | Bantuan (FAQ) & form upload produk
   ============================================================ */


// ---------- BANTUAN (FAQ / Cara Pesan / Pembayaran / Pengiriman) ----------
const HELP_CONTENT = {
    'cara-pesan': {
        title: 'Cara Pesan di KueKu',
        icon: 'fa-cart-shopping',
        steps: [
            'Pilih kue tradisional favoritmu, lalu klik <strong>Tambah</strong> untuk memasukkannya ke keranjang.',
            'Buka keranjang (ikon troli di kanan atas), atur jumlah, lalu klik <strong>Checkout</strong>.',
            'Masukkan kode promo bila punya, pilih metode pembayaran, lalu klik <strong>Konfirmasi Pembayaran</strong>.',
            'Pesanan tersimpan di database — pantau statusnya lewat ikon jam (Riwayat Pesanan) di header.',
            'Status berjalan otomatis: <strong>Diproses → Dikirim → Selesai</strong>.'
        ]
    },
    pembayaran: {
        title: 'Metode Pembayaran',
        icon: 'fa-wallet',
        steps: [
            'Transfer bank: <strong>BCA, Mandiri, BRI, BNI</strong> — ikuti nomor Virtual Account yang muncul.',
            'E-wallet: <strong>GoPay, OVO, Dana</strong> — bayar lewat aplikasi masing-masing.',
            '<strong>QRIS</strong> — scan kode QR dengan aplikasi apa pun.',
            '<strong>COD</strong> — bayar tunai saat pesanan diterima.',
            'Pembayaran pada demo ini <strong>simulasi</strong> — tidak ada uang yang ditagihkan.'
        ]
    },
    pengiriman: {
        title: 'Pengiriman',
        icon: 'fa-truck',
        steps: [
            '<strong>Gratis ongkir per toko</strong> untuk minimal 3 item dari toko yang sama (Rp10.000 per toko di bawah 3 item).',
            'Produser menyiapkan pesanan, lalu kurir menghubungi Anda untuk jadwal pengiriman.',
            'Area pengiriman saat ini: <strong>Jabodetabek</strong>.',
            'Pesanan diproses produser rumahan — estimasi kirim 1–2 hari setelah pembayaran.'
        ]
    },
    faq: {
        title: 'Pertanyaan Umum (FAQ)',
        icon: 'fa-circle-question',
        steps: [
            '<strong>Lupa password?</strong> Saat ini akun demo memakai email seperti <em>fatin@kueku.com</em> dengan password <em>fatin123</em>.',
            '<strong>Belum punya akun?</strong> Klik <strong>Masuk → Daftar</strong>, pilih peran Pembeli atau Penjual.',
            '<strong>Ingin berjualan?</strong> Daftar sebagai Penjual, lalu upload kue dari menu akun.',
            '<strong>Punya kode promo?</strong> Masukkan di kolom voucher saat checkout. Kode tidak dipublikasikan di halaman.',
            '<strong>Sudah menerima pesanan?</strong> Buka Riwayat Pesanan, klik <strong>Ulas</strong>, beri bintang, dan unggah foto produk untuk mendapat voucher.',
            '<strong>Data saya di mana?</strong> Akun dan pesanan tersimpan aman di server KueKu.'
        ]
    }
};

let helpScrollLock = 0;

const openHelp = (topic = 'cara-pesan') => {
    const modal = document.getElementById('helpModal');
    if (!modal) return;
    showHelpTopic(topic);
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
};

const showHelpTopic = (topic) => {
    const content = HELP_CONTENT[topic] || HELP_CONTENT['cara-pesan'];
    const body = document.getElementById('helpBody');
    if (!body) return;

    document.querySelectorAll('.help-tab').forEach(tab => {
        const on = tab.dataset.help === topic;
        tab.classList.toggle('active', on);
        tab.setAttribute('aria-pressed', String(on));
    });

    body.innerHTML = `
        <div class="help-topic">
            <div class="help-topic-head">
                <span class="help-topic-icon"><i class="fas ${content.icon}"></i></span>
                <h3>${content.title}</h3>
            </div>
            <ol class="help-steps">
                ${content.steps.map(s => `<li>${s}</li>`).join('')}
            </ol>
        </div>`;
};

const closeHelp = () => {
    document.getElementById('helpModal')?.classList.remove('active');
    const cartOpen = dom.cartSidebar && dom.cartSidebar.classList.contains('open');
    if (!document.querySelector('.modal-overlay.active') && !cartOpen) {
        document.body.style.overflow = '';
    }
};

// Tombol "Jadi Produser di KueKu" (footer) → halaman dashboard penjual
const startProducerRegister = () => {
    if (currentUser) {
        if (currentUser.role === 'producer' || currentUser.role === 'admin') {
            window.location.href = 'dashboard.html';
        } else {
            showToast('Akun Anda Pembeli. Login dengan akun penjual untuk dashboard.', 'info');
        }
        return;
    }
    window.location.href = 'dashboard.html';
};

// ---------- UPLOAD ----------
const openUploadModal = () => {
    if (!currentUser) {
        showToast('Silakan login terlebih dahulu!', 'error');
        showLoginModal();
        return;
    }

    const existing = document.getElementById('uploadModal');
    if (existing) {
        existing.classList.add('active');
        document.body.style.overflow = 'hidden';
        return;
    }

    const modal = document.createElement('div');
    modal.id = 'uploadModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content upload-modal-content" style="max-width:560px;max-height:90vh;overflow-y:auto;" role="dialog" aria-modal="true" aria-labelledby="uploadTitle">
            <div class="modal-header">
                <div class="modal-brand">
                    <span class="modal-logo-icon" aria-hidden="true">KK</span>
                    <span class="modal-logo-text" id="uploadTitle">Upload Produk</span>
                </div>
                <button type="button" class="modal-close" onclick="closeUploadModal()" aria-label="Tutup form upload">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
            <div class="upload-as">
                <i class="fas fa-store" aria-hidden="true"></i>
                <span>Upload sebagai: <strong>${escapeHTML(currentUser.name)}</strong></span>
            </div>
            <form id="uploadForm" class="upload-form" novalidate>
                <div class="upload-photo-field">
                    <span class="upload-label">Foto Produk <span class="required">*</span></span>
                    <div class="upload-dropzone" id="productDropzone" tabindex="0" role="button" aria-label="Pilih atau tarik foto produk ke sini">
                        <input type="file" id="productPhotoInput" accept="image/jpeg,image/png,image/webp" hidden />
                        <div class="upload-dropzone-empty" id="productPhotoEmpty">
                            <i class="fas fa-cloud-arrow-up" aria-hidden="true"></i>
                            <strong>Tarik foto ke sini</strong>
                            <span>atau klik untuk pilih · JPG/PNG/WebP · maks 2 MB</span>
                        </div>
                        <div class="upload-preview" id="productPhotoPreview" hidden>
                            <img id="productPhotoImg" alt="Pratinjau foto produk" />
                            <button type="button" class="upload-photo-remove" id="productPhotoRemove" aria-label="Hapus foto yang dipilih">
                                <i class="fas fa-xmark" aria-hidden="true"></i>
                            </button>
                        </div>
                    </div>
                    <details class="upload-url-fallback">
                        <summary>Atau pakai URL / path gambar</summary>
                        <div class="input-icon-wrapper">
                            <i class="fas fa-image" aria-hidden="true"></i>
                            <input type="text" id="productImage" placeholder="https://contoh.com/foto.jpg atau img/products/kue-lapis.jpg" />
                        </div>
                    </details>
                    <p class="upload-photo-error" id="productPhotoError" role="alert" hidden></p>
                </div>

                <div class="form-group">
                    <label for="productName">Nama Kue <span class="required">*</span></label>
                    <div class="input-icon-wrapper">
                        <i class="fas fa-cake-candles" aria-hidden="true"></i>
                        <input type="text" id="productName" placeholder="Contoh: Kue Lapis Legit" maxlength="100" required />
                    </div>
                </div>

                <div class="form-group">
                    <span class="upload-label">Kategori <span class="required">*</span></span>
                    <div class="upload-categories" role="radiogroup" aria-label="Kategori produk">
                        <label class="upload-category">
                            <input type="radio" name="productCategory" value="basah" />
                            <span class="upload-category-box">
                                <i class="fas fa-water" aria-hidden="true"></i>
                                <strong>Kue Basah</strong>
                                <small>Lembut &amp; segar</small>
                            </span>
                        </label>
                        <label class="upload-category">
                            <input type="radio" name="productCategory" value="kering" />
                            <span class="upload-category-box">
                                <i class="fas fa-cookie" aria-hidden="true"></i>
                                <strong>Kue Kering</strong>
                                <small>Renyah &amp; tahan lama</small>
                            </span>
                        </label>
                        <label class="upload-category">
                            <input type="radio" name="productCategory" value="goreng" />
                            <span class="upload-category-box">
                                <i class="fas fa-fire" aria-hidden="true"></i>
                                <strong>Kue Goreng</strong>
                                <small>Hangat &amp; gurih</small>
                            </span>
                        </label>
                    </div>
                </div>

                <div class="upload-row">
                    <div class="form-group">
                        <label for="productPrice">Harga (Rp) <span class="required">*</span></label>
                        <div class="input-icon-wrapper">
                            <i class="fas fa-money-bill-wave" aria-hidden="true"></i>
                            <input type="number" id="productPrice" placeholder="25000" min="1000" inputmode="numeric" required />
                        </div>
                        <small class="upload-hint" id="priceHint">Contoh: 25000</small>
                    </div>
                    <div class="form-group">
                        <label for="productStock">Stok <span class="required">*</span></label>
                        <div class="input-icon-wrapper">
                            <i class="fas fa-boxes-stacked" aria-hidden="true"></i>
                            <input type="number" id="productStock" placeholder="10" min="0" value="10" inputmode="numeric" required />
                        </div>
                    </div>
                </div>

                <div class="form-group">
                    <label for="productDescription">Deskripsi <span class="required">*</span></label>
                    <div class="input-icon-wrapper align-top">
                        <i class="fas fa-align-left" aria-hidden="true"></i>
                        <textarea id="productDescription" placeholder="Ceritakan rasa, tekstur, dan keunggulan kue Anda..." rows="3" maxlength="500" required></textarea>
                    </div>
                </div>

                <div class="form-group">
                    <label for="productBadge">Badge (opsional)</label>
                    <div class="input-icon-wrapper">
                        <i class="fas fa-medal" aria-hidden="true"></i>
                        <select id="productBadge">
                            <option value="">Tanpa Badge</option>
                            <option value="populer">Populer</option>
                            <option value="best seller">Best Seller</option>
                            <option value="favorit">Favorit</option>
                        </select>
                    </div>
                </div>

                <div class="upload-actions">
                    <button type="button" class="btn btn-outline" data-upload-cancel style="flex:1;">Batal</button>
                    <button type="submit" class="btn btn-primary" id="uploadSubmitBtn" style="flex:2;">
                        <i class="fas fa-cloud-arrow-up" aria-hidden="true"></i> Unggah Produk
                    </button>
                </div>
            </form>
        </div>
    `;
    document.body.appendChild(modal);
    requestAnimationFrame(() => {
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    });

    // ---------- FOTO: DROPZONE, PREVIEW, VALIDASI ----------
    let selectedPhotoFile = null;
    let previewObjectUrl = null;

    const dropzone = document.getElementById('productDropzone');
    const fileInput = document.getElementById('productPhotoInput');
    const emptyEl = document.getElementById('productPhotoEmpty');
    const previewEl = document.getElementById('productPhotoPreview');
    const previewImg = document.getElementById('productPhotoImg');
    const removeBtn = document.getElementById('productPhotoRemove');
    const photoError = document.getElementById('productPhotoError');
    const imageInput = document.getElementById('productImage');
    const submitBtn = document.getElementById('uploadSubmitBtn');

    const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
    const MAX_BYTES = 2 * 1024 * 1024;

    const showPhotoError = (message) => {
        if (!photoError) return;
        photoError.textContent = message;
        photoError.hidden = false;
    };

    const clearPhoto = () => {
        selectedPhotoFile = null;
        if (previewObjectUrl) {
            URL.revokeObjectURL(previewObjectUrl);
            previewObjectUrl = null;
        }
        if (previewImg) previewImg.removeAttribute('src');
        if (previewEl) previewEl.hidden = true;
        if (emptyEl) emptyEl.hidden = false;
        if (fileInput) fileInput.value = '';
        if (photoError) photoError.hidden = true;
    };

    const selectPhoto = (file) => {
        if (!file) return;

        if (!ACCEPTED_TYPES.includes(file.type)) {
            showPhotoError('Format foto harus JPG, PNG, atau WebP.');
            return;
        }
        if (file.size > MAX_BYTES) {
            showPhotoError('Ukuran foto maksimal 2 MB.');
            return;
        }

        selectedPhotoFile = file;
        if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = URL.createObjectURL(file);
        if (previewImg) previewImg.src = previewObjectUrl;
        if (previewEl) previewEl.hidden = false;
        if (emptyEl) emptyEl.hidden = true;
        if (photoError) photoError.hidden = true;
        if (imageInput) imageInput.value = '';
    };

    dropzone?.addEventListener('click', (event) => {
        if (event.target === fileInput) return;
        if (event.target.closest('#productPhotoRemove')) return;
        fileInput?.click();
    });

    dropzone?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            fileInput?.click();
        }
    });

    fileInput?.addEventListener('change', () => {
        selectPhoto(fileInput.files && fileInput.files[0]);
    });

    ['dragenter', 'dragover'].forEach((type) => {
        dropzone?.addEventListener(type, (event) => {
            event.preventDefault();
            dropzone.classList.add('is-dragging');
        });
    });

    ['dragleave', 'drop'].forEach((type) => {
        dropzone?.addEventListener(type, (event) => {
            event.preventDefault();
            dropzone.classList.remove('is-dragging');
        });
    });

    dropzone?.addEventListener('drop', (event) => {
        const file = event.dataTransfer?.files?.[0];
        if (file) selectPhoto(file);
    });

    removeBtn?.addEventListener('click', (event) => {
        event.stopPropagation();
        clearPhoto();
    });

    imageInput?.addEventListener('input', () => {
        if (imageInput.value.trim() && selectedPhotoFile) clearPhoto();
    });

    // Petunjuk harga: tampilkan format rupiah saat diketik.
    const priceInput = document.getElementById('productPrice');
    const priceHint = document.getElementById('priceHint');
    priceInput?.addEventListener('input', () => {
        const value = parseInt(priceInput.value, 10);
        if (priceHint) {
            priceHint.textContent = Number.isFinite(value) && value > 0
                ? formatPrice(value)
                : 'Contoh: 25000';
        }
    });

    modal.querySelector('[data-upload-cancel]')?.addEventListener('click', () => {
        clearPhoto();
        closeUploadModal();
    });

    document.getElementById('uploadForm').addEventListener('submit', async (e) => {
        e.preventDefault();

        const name = document.getElementById('productName').value.trim();
        const categoryEl = document.querySelector('input[name="productCategory"]:checked');
        const category = categoryEl ? categoryEl.value : '';
        const price = parseInt(document.getElementById('productPrice').value, 10);
        const stock = parseInt(document.getElementById('productStock').value, 10);
        const description = document.getElementById('productDescription').value.trim();
        const badge = document.getElementById('productBadge').value || null;
        let image = imageInput ? imageInput.value.trim() : '';

        if (!name || !category || !Number.isFinite(price) || price <= 0 || !description || !Number.isFinite(stock) || stock < 0) {
            showToast('Lengkapi nama, kategori, harga, stok, dan deskripsi.', 'error');
            return;
        }
        if (!selectedPhotoFile && !image) {
            showToast('Pilih foto produk dulu.', 'error');
            showPhotoError('Foto produk wajib diisi.');
            return;
        }
        if (!selectedPhotoFile && !/^https?:\/\//i.test(image) && !/^img\//i.test(image)) {
            showToast('Foto harus URL (https://...) atau path img/...', 'error');
            return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Menyimpan...';

        try {
            if (selectedPhotoFile) {
                submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Mengunggah foto...';
                const formData = new FormData();
                formData.append('photo', selectedPhotoFile);

                // headers kosong -> biarkan browser menulis multipart boundary sendiri
                const uploaded = await api('api/upload.php', {
                    method: 'POST',
                    body: formData,
                    headers: {}
                });
                image = uploaded.path;
            }

            submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Menyimpan produk...';
            const data = await api('api/products.php', {
                method: 'POST',
                body: JSON.stringify({ name, category, price, image, description, badge, stock })
            });

            clearPhoto();
            closeUploadModal();
            await refreshProducts();
            await refreshProducers();
            try {
                const session = await api('api/auth.php?action=session');
                if (session.user) currentUser = session.user;
            } catch (err) { /* sesi lama tetap dipakai */ }
            renderProducts();
            renderProducers();
            updateStatsTargets();
            updateUserUI();
            if (document.getElementById('sellerDashBody')
                || document.getElementById('sellerDashboard')?.classList.contains('active')) {
                if (typeof renderSellerDashboard === 'function') renderSellerDashboard();
            }
            showToast(data.message || `"${name}" berhasil diupload!`, 'success');
        } catch (err) {
            showToast(err.message || 'Gagal mengupload produk', 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<i class="fas fa-cloud-arrow-up" aria-hidden="true"></i> Unggah Produk';
        }
    });
};

const closeUploadModal = () => {
    const modal = document.getElementById('uploadModal');
    if (!modal) return;
    modal.classList.remove('active');
    const cartOpen = dom.cartSidebar && dom.cartSidebar.classList.contains('open');
    if (!document.querySelector('.modal-overlay.active') && !cartOpen) {
        document.body.style.overflow = '';
    }
    // Jangan hapus modal yang sempat dibuka ulang dalam 300 ms.
    setTimeout(() => {
        if (modal && !modal.classList.contains('active')) modal.remove();
    }, 300);
};
