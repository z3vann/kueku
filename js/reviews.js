/* ============================================================
   KueKu - reviews.js | Rating bintang, ulasan pembeli, foto barang
   - Foto ulasan: kamera langsung, galeri, atau tarik-lepas (maks 3)
   - Foto dikecilkan otomatis di browser sebelum diunggah
   - Algoritma tampilan "manusiawi": ringkasan jujur, urutan paling
     membantu, dan mikro-salinan yang memandu pembeli
   ============================================================ */

const REVIEW_MAX_PHOTOS = 3;
const REVIEW_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
const REVIEW_PHOTO_MAX_EDGE = 1600;

const REVIEW_RATING_HINTS = {
    0: 'Ketuk bintang untuk mulai menilai.',
    1: 'Kecewa? Ceritakan kendalanya supaya penjual bisa memperbaiki.',
    2: 'Kurang pas. Bagian mana yang perlu ditingkatkan?',
    3: 'Cukup. Ada saran supaya makin enak?',
    4: 'Hampir sempurna. Apa yang paling kamu suka?',
    5: 'Sempurna! Bagikan rasa dan kemasannya ke pembeli lain.'
};

const REVIEW_STATE = {
    productId: null,
    selectedRating: 0,
    submitting: false,
    photos: [],
    reviews: [],
    reviewPhotos: new Map(),
    sortMode: 'newest'
};

/* ---------- FOTO: STATE & UTIL ---------- */

const reviewPhotoSrc = (photo) => photo?.previewUrl || photo?.path || '';

const releasePhotoPreview = (photo) => {
    if (photo?.previewUrl) {
        URL.revokeObjectURL(photo.previewUrl);
    }
};

const resetReviewPhotos = () => {
    REVIEW_STATE.photos.forEach(releasePhotoPreview);
    REVIEW_STATE.photos = [];
};

const prepareReviewState = (data) => {
    resetReviewPhotos();
    REVIEW_STATE.selectedRating = data?.my_review ? Number(data.my_review.rating) || 0 : 0;
    REVIEW_STATE.sortMode = 'newest';
    REVIEW_STATE.reviews = Array.isArray(data?.reviews) ? data.reviews.slice() : [];
    REVIEW_STATE.reviewPhotos = new Map();

    const mine = data?.my_review;
    const minePhotos = Array.isArray(mine?.photos) && mine.photos.length
        ? mine.photos
        : (mine?.photo ? [mine.photo] : []);

    REVIEW_STATE.photos = minePhotos
        .filter((path) => typeof path === 'string' && path)
        .slice(0, REVIEW_MAX_PHOTOS)
        .map((path) => ({ path, file: null, previewUrl: '' }));
};

/* ---------- FOTO: PERKECIL GAMBAR DI BROWSER ---------- */

const canvasToBlob = (canvas, type, quality) => new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
});

const loadPhotoSource = async (file) => {
    if (typeof createImageBitmap === 'function') {
        try {
            return await createImageBitmap(file, { imageOrientation: 'from-image' });
        } catch (err) {
            // Browser lama tidak mendukung opsi orientasi; pakai jalur <img>.
        }
    }

    return await new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Foto tidak bisa dibaca. Coba JPG atau PNG lain.'));
        };
        img.src = url;
    });
};

const drawPhotoCanvas = (source, width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Browser ini tidak bisa memproses foto.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
};

// Foto kamera ponsel sering 4–8 MB. Kecilkan dulu supaya unggahan
// tidak gagal karena batas 2 MB — sekaligus membuang metadata lokasi.
const compressReviewPhoto = async (file) => {
    const source = await loadPhotoSource(file);
    const sourceWidth = source.width || source.naturalWidth || 1;
    const sourceHeight = source.height || source.naturalHeight || 1;

    let scale = Math.min(1, REVIEW_PHOTO_MAX_EDGE / Math.max(sourceWidth, sourceHeight));
    let quality = 0.86;
    let blob = null;

    for (let attempt = 0; attempt < 4; attempt += 1) {
        const canvas = drawPhotoCanvas(source, sourceWidth * scale, sourceHeight * scale);

        while (quality >= 0.56) {
            blob = await canvasToBlob(canvas, 'image/jpeg', quality);
            if (blob && blob.size <= REVIEW_PHOTO_MAX_BYTES) break;
            quality -= 0.08;
        }

        if (blob && blob.size <= REVIEW_PHOTO_MAX_BYTES) break;

        // Masih terlalu besar: perkecil dimensi lalu ulang.
        scale *= 0.8;
        quality = 0.72;
    }

    if (typeof source.close === 'function') source.close();

    if (!blob || blob.size > REVIEW_PHOTO_MAX_BYTES) {
        throw new Error('Foto masih terlalu besar. Coba pilih foto lain atau ambil ulang.');
    }

    return new File([blob], `ulasan-${Date.now()}.jpg`, { type: 'image/jpeg' });
};

/* ---------- FOTO: URL UNTUK MODAL ---------- */

const photosOfReview = (item) => {
    if (Array.isArray(item?.photos) && item.photos.length) {
        return item.photos.filter(Boolean);
    }
    return item?.photo ? [item.photo] : [];
};

/* ---------- MODAL FOTO ---------- */

const closeReviewPhoto = () => {
    const modal = document.getElementById('reviewPhotoModal');
    if (!modal) return;
    modal._cleanup?.();
    modal.remove();
};

const openReviewPhoto = (photos, startIndex = 0, alt = 'Foto ulasan') => {
    const list = (Array.isArray(photos) ? photos : [photos]).filter(Boolean);
    if (!list.length) return;

    closeReviewPhoto();

    let index = Math.min(Math.max(0, Number(startIndex) || 0), list.length - 1);
    const many = list.length > 1;

    const modal = document.createElement('div');
    modal.id = 'reviewPhotoModal';
    modal.className = 'modal-overlay review-photo-modal active';
    modal.innerHTML = `
        <button type="button" class="review-photo-backdrop" data-review-photo-close aria-label="Tutup foto"></button>
        <figure class="review-photo-figure" role="dialog" aria-modal="true" aria-label="${escapeHTML(alt)}">
            <button type="button" class="modal-close review-photo-close" data-review-photo-close aria-label="Tutup foto">
                <i class="fas fa-times" aria-hidden="true"></i>
            </button>
            <img id="reviewPhotoViewerImg" src="${escapeHTML(list[index])}" alt="${escapeHTML(alt)}" />
            <figcaption>
                <span id="reviewPhotoViewerCaption">${escapeHTML(alt)}</span>
                ${many ? `<span class="review-photo-index" id="reviewPhotoViewerIndex">${index + 1} / ${list.length}</span>` : ''}
            </figcaption>
            ${many ? `
                <button type="button" class="review-photo-nav prev" data-review-photo-step="-1" aria-label="Foto sebelumnya">
                    <i class="fas fa-chevron-left" aria-hidden="true"></i>
                </button>
                <button type="button" class="review-photo-nav next" data-review-photo-step="1" aria-label="Foto berikutnya">
                    <i class="fas fa-chevron-right" aria-hidden="true"></i>
                </button>` : ''}
        </figure>`;
    document.body.appendChild(modal);

    const img = modal.querySelector('#reviewPhotoViewerImg');
    const counter = modal.querySelector('#reviewPhotoViewerIndex');

    const render = () => {
        if (img) img.src = list[index];
        if (counter) counter.textContent = `${index + 1} / ${list.length}`;
    };

    const step = (delta) => {
        index = (index + delta + list.length) % list.length;
        render();
    };

    modal.querySelectorAll('[data-review-photo-close]').forEach((el) => {
        el.addEventListener('click', closeReviewPhoto);
    });
    modal.querySelectorAll('[data-review-photo-step]').forEach((el) => {
        el.addEventListener('click', () => step(parseInt(el.dataset.reviewPhotoStep, 10) || 1));
    });

    const onKey = (event) => {
        if (event.key === 'Escape') closeReviewPhoto();
        else if (event.key === 'ArrowLeft' && many) step(-1);
        else if (event.key === 'ArrowRight' && many) step(1);
    };

    document.addEventListener('keydown', onKey);
    modal._cleanup = () => document.removeEventListener('keydown', onKey);
};

/* ---------- HADIAH ULASAN ---------- */

const showReviewReward = (reward) => {
    if (!reward || !reward.code) return;

    document.getElementById('rewardModal')?.remove();

    const valueLabel = reward.type === 'percent'
        ? `Diskon ${reward.value}%`
        : reward.type === 'flat'
            ? `Potongan ${formatPrice(reward.value)}`
            : 'Gratis ongkir';

    const modal = document.createElement('div');
    modal.id = 'rewardModal';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
        <div class="modal-content reward-modal" role="dialog" aria-modal="true" aria-labelledby="rewardTitle">
            <button type="button" class="modal-close reward-close" data-reward-close aria-label="Tutup hadiah">
                <i class="fas fa-times" aria-hidden="true"></i>
            </button>
            <div class="reward-burst" aria-hidden="true"><i class="fas fa-gift"></i></div>
            <h2 id="rewardTitle">Terima kasih!</h2>
            <p>Ulasanmu membantu pembeli lain. Ini voucher hadiahmu:</p>
            <div class="reward-code-box">
                <span class="reward-code-label">${escapeHTML(reward.label || valueLabel)}</span>
                <strong class="reward-code">${escapeHTML(reward.code)}</strong>
            </div>
            <div class="reward-actions">
                <button type="button" class="btn btn-outline" data-reward-copy>
                    <i class="fas fa-copy" aria-hidden="true"></i> Salin
                </button>
                <button type="button" class="btn btn-primary" data-reward-use>
                    <i class="fas fa-ticket" aria-hidden="true"></i> Pakai
                </button>
            </div>
        </div>`;
    document.body.appendChild(modal);
    requestAnimationFrame(() => modal.classList.add('active'));

    const close = () => modal.remove();
    modal.querySelector('[data-reward-close]')?.addEventListener('click', close);
    modal.querySelector('[data-reward-copy]')?.addEventListener('click', () => {
        window.copyVoucherCode?.(reward.code);
    });
    modal.querySelector('[data-reward-use]')?.addEventListener('click', () => {
        close();
        window.applyRewardVoucher?.(reward.code);
    });
};

/* ---------- TAMPILAN BINTANG & TANGGAL ---------- */

const reviewStarsHTML = (rating, className = 'review-stars') => {
    const value = Math.max(0, Math.min(5, Number(rating) || 0));
    const full = Math.floor(value);
    const half = value - full >= 0.5;
    let icons = '';

    for (let i = 0; i < 5; i++) {
        if (i < full) icons += '<i class="fas fa-star" aria-hidden="true"></i>';
        else if (i === full && half) icons += '<i class="fas fa-star-half-stroke" aria-hidden="true"></i>';
        else icons += '<i class="far fa-star" aria-hidden="true"></i>';
    }
    return `<span class="${className}" aria-label="${value} dari 5 bintang">${icons}</span>`;
};

const reviewInitials = (name) => String(name || 'P')
    .split(/\s+/).filter(Boolean).slice(0, 2)
    .map(word => word[0].toUpperCase()).join('') || 'P';

const reviewDateValue = (raw) => {
    if (!raw) return 0;
    const date = new Date(String(raw).replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? 0 : date.getTime();
};

const formatReviewDate = (raw) => {
    if (!raw) return '';
    const date = new Date(String(raw).replace(' ', 'T'));
    if (Number.isNaN(date.getTime())) return String(raw);
    return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

const reviewDistributionRows = (distribution, total) => [5, 4, 3, 2, 1].map(star => {
    const jumlah = Number(distribution?.[star] || 0);
    const persen = total > 0 ? Math.round((jumlah / total) * 100) : 0;
    return `
        <div class="review-bar-row">
            <span class="review-bar-label">${star} <i class="fas fa-star" aria-hidden="true"></i></span>
            <span class="review-bar-track"><span class="review-bar-fill" style="width:${persen}%"></span></span>
            <span class="review-bar-count">${jumlah}</span>
        </div>`;
}).join('');

/* ---------- RINGKASAN ---------- */

const reviewSummaryStatsHTML = (summary) => {
    const parts = [`${summary.count} ulasan`];
    if (summary.verified) parts.push(`${summary.verified} pembelian terverifikasi`);
    if (summary.with_photo) parts.push(`${summary.with_photo} dengan foto`);
    return `<p class="review-summary-stats">${parts.join(' · ')}</p>`;
};

/* ---------- FORM ULASAN ---------- */

const reviewFormHTML = (data) => {
    if (!data.can_review) {
        if (!currentUser) {
            return `
                <div class="review-login-note">
                    <i class="fas fa-user-lock" aria-hidden="true"></i>
                    <p>${escapeHTML(data.notice || 'Masuk dulu untuk memberi rating.')}</p>
                    <button type="button" class="btn btn-primary btn-sm" onclick="showLoginModal()">
                        <i class="fas fa-right-to-bracket" aria-hidden="true"></i> Masuk
                    </button>
                </div>`;
        }
        return `
            <div class="review-login-note">
                <i class="fas fa-circle-info" aria-hidden="true"></i>
                <p>${escapeHTML(data.notice || 'Anda tidak dapat menilai produk ini.')}</p>
            </div>`;
    }

    const mine = data.my_review;
    const rating = mine ? mine.rating : 0;
    const comment = mine ? escapeHTML(mine.comment || '') : '';

    return `
        <form class="review-form" id="reviewForm" novalidate>
            <div class="review-form-head">
                <span class="review-form-title">${mine ? 'Ubah ulasanmu' : 'Beri rating produk ini'}</span>
                <div class="review-star-picker" id="reviewStarPicker" role="radiogroup" aria-label="Pilih jumlah bintang">
                    ${[1, 2, 3, 4, 5].map(star => `
                        <button type="button" class="review-star-btn ${star <= rating ? 'active' : ''}"
                                data-star="${star}" role="radio" aria-checked="${star === rating}"
                                aria-label="${star} bintang">
                            <i class="fas fa-star" aria-hidden="true"></i>
                        </button>`).join('')}
                </div>
            </div>
            <p class="review-rating-hint" id="reviewRatingHint">${REVIEW_RATING_HINTS[rating] || REVIEW_RATING_HINTS[0]}</p>
            <label class="sr-only" for="reviewCommentInput">Tulis ulasan</label>
            <textarea id="reviewCommentInput" class="review-comment-input" maxlength="500" rows="3"
                      placeholder="Ceritakan rasa, tekstur, kemasan, atau pengirimannya...">${comment}</textarea>
            <div class="review-photo-field" id="reviewPhotoField">
                <div class="review-photo-head">
                    <span><i class="fas fa-camera" aria-hidden="true"></i> Foto barang <small>(opsional, maks ${REVIEW_MAX_PHOTOS})</small></span>
                    <span class="review-photo-limit" id="reviewPhotoCounter">${REVIEW_STATE.photos.length}/${REVIEW_MAX_PHOTOS}</span>
                </div>
                <div class="review-photo-actions">
                    <button type="button" class="review-photo-pick" id="reviewCameraBtn">
                        <i class="fas fa-camera" aria-hidden="true"></i>
                        <span>Ambil foto</span>
                    </button>
                    <button type="button" class="review-photo-pick review-photo-pick-alt" id="reviewGalleryBtn">
                        <i class="fas fa-images" aria-hidden="true"></i>
                        <span>Pilih galeri</span>
                    </button>
                </div>
                <input type="file" id="reviewCameraInput" accept="image/*" capture="environment" hidden />
                <input type="file" id="reviewGalleryInput" accept="image/jpeg,image/png,image/webp" multiple hidden />
                <div class="review-photo-grid" id="reviewPhotoGrid" hidden></div>
                <div class="review-photo-empty" id="reviewPhotoEmpty" role="button" tabindex="0" aria-label="Pilih foto dari galeri">
                    <i class="fas fa-camera-retro" aria-hidden="true"></i>
                    <strong>Foto asli bantu pembeli lain</strong>
                    <span>Ambil langsung, pilih dari galeri, atau tarik foto ke sini. Foto dikecilkan otomatis.</span>
                </div>
                <p class="review-photo-error" id="reviewPhotoError" role="alert" hidden></p>
            </div>
            <div class="review-form-foot">
                <span class="review-char-count" id="reviewCharCount">${comment.length}/500</span>
                <button type="submit" class="btn btn-primary btn-sm" id="reviewSubmitBtn" ${rating ? '' : 'disabled'}>
                    <i class="fas fa-paper-plane" aria-hidden="true"></i> ${mine ? 'Perbarui Ulasan' : 'Kirim Ulasan'}
                </button>
            </div>
            <p class="review-form-error" id="reviewFormError" role="alert" hidden></p>
        </form>`;
};

/* ---------- DAFTAR ULASAN ---------- */

const reviewHelpfulness = (item) => {
    const photos = photosOfReview(item).length;
    const words = String(item.comment || '').trim().split(/\s+/).filter(Boolean).length;

    let score = 0;
    score += Math.min(photos, REVIEW_MAX_PHOTOS) * 3;   // ulasan berfoto paling membantu
    score += item.verified_purchase ? 3 : 0;            // pengalaman pembelian nyata
    score += Math.min(words, 40) / 8;                   // cerita yang cukup detail
    score += item.is_mine ? 0.5 : 0;                    // ulasan sendiri mudah ditemukan
    return score;
};

const sortReviewItems = (reviews) => {
    const list = (reviews || []).slice();

    if (REVIEW_STATE.sortMode === 'helpful') {
        return list.sort((a, b) => reviewHelpfulness(b) - reviewHelpfulness(a)
            || reviewDateValue(b.created_at) - reviewDateValue(a.created_at));
    }

    return list.sort((a, b) => reviewDateValue(b.created_at) - reviewDateValue(a.created_at)
        || (Number(b.id) || 0) - (Number(a.id) || 0));
};

const reviewGalleryHTML = (item) => {
    const photos = photosOfReview(item);
    if (!photos.length) return '';

    const alt = `Foto ulasan ${item.user_name}`;
    return `
        <div class="review-gallery">
            ${photos.map((src, index) => `
                <button type="button" class="review-photo-thumb"
                        data-review-photo data-review-id="${item.id}" data-photo-index="${index}"
                        aria-label="Lihat ${alt} (${index + 1} dari ${photos.length})">
                    <img src="${escapeHTML(src)}" alt="${escapeHTML(alt)}" loading="lazy" />
                </button>`).join('')}
            ${photos.length > 1 ? `<span class="review-gallery-count"><i class="fas fa-camera" aria-hidden="true"></i> ${photos.length}</span>` : ''}
        </div>`;
};

const reviewListHTML = (reviews) => {
    REVIEW_STATE.reviewPhotos = new Map();
    (reviews || []).forEach((item) => {
        REVIEW_STATE.reviewPhotos.set(Number(item.id), photosOfReview(item));
    });

    if (!reviews.length) {
        return `
            <div class="review-empty">
                <i class="far fa-comment-dots" aria-hidden="true"></i>
                <p>Belum ada ulasan. Jadi yang pertama memberi rating!</p>
            </div>`;
    }

    return reviews.map(item => `
        <article class="review-item">
            <div class="review-item-head">
                <span class="review-avatar" aria-hidden="true">${escapeHTML(reviewInitials(item.user_name))}</span>
                <div class="review-item-meta">
                    <span class="review-item-name">
                        ${escapeHTML(item.user_name)}
                        ${item.is_mine ? '<span class="review-mine-tag">Ulasanmu</span>' : ''}
                    </span>
                    ${item.verified_purchase ? '<span class="review-verified"><i class="fas fa-circle-check" aria-hidden="true"></i> Pembelian terverifikasi</span>' : ''}
                    <time class="review-item-date" datetime="${escapeHTML(item.created_at)}">${formatReviewDate(item.created_at)}</time>
                </div>
                ${reviewStarsHTML(item.rating, 'review-item-stars')}
            </div>
            ${item.comment ? `<p class="review-item-text">${escapeHTML(item.comment)}</p>` : ''}
            ${reviewGalleryHTML(item)}
            ${item.is_mine ? `
                <button type="button" class="review-delete" data-review-id="${item.id}">
                    <i class="fas fa-trash" aria-hidden="true"></i> Hapus ulasan
                </button>` : ''}
        </article>
    `).join('');
};

/* ---------- RENDER SECTION ---------- */

const renderReviewSection = (data) => {
    const summary = data.summary || { avg: 0, count: 0, distribution: {} };
    REVIEW_STATE.reviews = Array.isArray(data.reviews) ? data.reviews.slice() : [];
    REVIEW_STATE.sortMode = REVIEW_STATE.sortMode || 'newest';
    const sorted = sortReviewItems(REVIEW_STATE.reviews);

    return `
        <section class="review-section" aria-labelledby="reviewTitle">
            <div class="review-head">
                <h3 class="review-title" id="reviewTitle">
                    <i class="fas fa-star" aria-hidden="true"></i> Ulasan Pembeli
                </h3>
                <div class="review-sort" role="group" aria-label="Urutkan ulasan">
                    <button type="button" class="review-sort-btn ${REVIEW_STATE.sortMode === 'newest' ? 'active' : ''}" data-review-sort="newest">Terbaru</button>
                    <button type="button" class="review-sort-btn ${REVIEW_STATE.sortMode === 'helpful' ? 'active' : ''}" data-review-sort="helpful">Paling membantu</button>
                </div>
            </div>
            <div class="review-summary">
                <div class="review-score">
                    <strong>${Number(summary.avg).toFixed(1)}</strong>
                    ${reviewStarsHTML(summary.avg)}
                    <span class="review-score-note">dari 5 bintang</span>
                    ${reviewSummaryStatsHTML(summary)}
                </div>
                <div class="review-bars">${reviewDistributionRows(summary.distribution, summary.count)}</div>
            </div>
            <p class="review-algorithm-note">
                <i class="fas fa-circle-info" aria-hidden="true"></i>
                Rating mempertimbangkan pembelian terverifikasi dan kebaruan ulasan, jadi satu ulasan baru tidak langsung membuat skor sempurna.
            </p>
            ${reviewFormHTML(data)}
            <div class="review-list" id="reviewList">${reviewListHTML(sorted)}</div>
        </section>`;
};

const setReviewRating = (section, value) => {
    REVIEW_STATE.selectedRating = value;
    section.querySelectorAll('.review-star-btn').forEach(btn => {
        const star = parseInt(btn.dataset.star, 10);
        const on = star <= value;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-checked', String(star === value));
    });

    const hint = section.querySelector('#reviewRatingHint');
    if (hint) hint.textContent = REVIEW_RATING_HINTS[value] || REVIEW_RATING_HINTS[0];

    const submitBtn = section.querySelector('#reviewSubmitBtn');
    if (submitBtn && !REVIEW_STATE.submitting) submitBtn.disabled = !value;
};

const applyReviewSummary = (productId, summary) => {
    const product = PRODUCTS.find(p => p.id === productId);
    if (!product) return;
    product.rating = Number(summary.avg) || 0;
    product.reviews = Number(summary.count) || 0;
};

/* ---------- FOTO: RENDER & BIND ---------- */

const reviewPhotoTilesHTML = () => REVIEW_STATE.photos.map((photo, index) => `
    <div class="review-photo-tile" data-photo-index="${index}">
        <img src="${escapeHTML(reviewPhotoSrc(photo))}" alt="Foto ulasan ${index + 1}" />
        ${index === 0 ? '<span class="review-photo-badge">Foto utama</span>' : ''}
        <button type="button" class="review-photo-remove" data-photo-remove="${index}" aria-label="Hapus foto ${index + 1}">
            <i class="fas fa-xmark" aria-hidden="true"></i>
        </button>
    </div>
`).join('');

const renderReviewPhotos = (section) => {
    const grid = section.querySelector('#reviewPhotoGrid');
    const empty = section.querySelector('#reviewPhotoEmpty');
    const counter = section.querySelector('#reviewPhotoCounter');
    const full = REVIEW_STATE.photos.length >= REVIEW_MAX_PHOTOS;

    if (grid) {
        grid.innerHTML = reviewPhotoTilesHTML();
        grid.hidden = REVIEW_STATE.photos.length === 0;
    }
    if (empty) empty.hidden = REVIEW_STATE.photos.length > 0;
    if (counter) counter.textContent = `${REVIEW_STATE.photos.length}/${REVIEW_MAX_PHOTOS}`;

    section.querySelectorAll('#reviewCameraBtn, #reviewGalleryBtn').forEach((btn) => {
        btn.disabled = full;
        btn.classList.toggle('is-disabled', full);
    });
};

const showReviewPhotoError = (section, message) => {
    const el = section.querySelector('#reviewPhotoError');
    if (!el) return;
    el.textContent = message || '';
    el.hidden = !message;
};

const addReviewPhotoFiles = async (section, fileList) => {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;

    const remaining = REVIEW_MAX_PHOTOS - REVIEW_STATE.photos.length;
    if (remaining <= 0) {
        showReviewPhotoError(section, `Maksimal ${REVIEW_MAX_PHOTOS} foto per ulasan.`);
        return;
    }

    showReviewPhotoError(section, '');

    const cameras = section.querySelectorAll('#reviewCameraBtn, #reviewGalleryBtn');
    cameras.forEach((btn) => {
        btn.disabled = true;
        btn.classList.add('is-disabled');
    });

    let lastError = '';

    for (const file of files.slice(0, remaining)) {
        if (REVIEW_STATE.photos.length >= REVIEW_MAX_PHOTOS) break;

        try {
            const isHeic = /heic|heif/i.test(file.type || '') || /\.(heic|heif)$/i.test(file.name || '');
            if (isHeic) {
                throw new Error('Foto HEIC belum didukung di semua browser. Pakai kamera di sini atau ubah ke JPG.');
            }

            const isImage = (file.type && file.type.startsWith('image/'))
                || /\.(jpe?g|png|webp)$/i.test(file.name || '');
            if (!isImage) {
                throw new Error('Format foto harus JPG, PNG, atau WebP.');
            }

            const prepared = await compressReviewPhoto(file);
            if (REVIEW_STATE.photos.length >= REVIEW_MAX_PHOTOS) break;

            REVIEW_STATE.photos.push({
                path: '',
                file: prepared,
                previewUrl: URL.createObjectURL(prepared)
            });
        } catch (err) {
            lastError = err.message || 'Foto gagal diproses.';
        }
    }

    renderReviewPhotos(section);

    if (lastError) {
        showReviewPhotoError(section, lastError);
    } else if (files.length > remaining) {
        showReviewPhotoError(section, `Maksimal ${REVIEW_MAX_PHOTOS} foto per ulasan.`);
    }
};

/* ---------- DAFTAR: BIND ---------- */

const bindReviewList = (section) => {
    section.querySelectorAll('[data-review-photo]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const reviewId = Number(btn.dataset.reviewId);
            const photos = REVIEW_STATE.reviewPhotos.get(reviewId) || [];
            openReviewPhoto(photos, parseInt(btn.dataset.photoIndex, 10) || 0, 'Foto ulasan');
        });
    });

    section.querySelectorAll('.review-delete').forEach(btn => {
        btn.addEventListener('click', () => deleteReview(parseInt(btn.dataset.reviewId, 10)));
    });
};

const bindReviewSort = (section) => {
    section.querySelectorAll('[data-review-sort]').forEach((btn) => {
        btn.addEventListener('click', () => {
            REVIEW_STATE.sortMode = btn.dataset.reviewSort === 'helpful' ? 'helpful' : 'newest';
            section.querySelectorAll('[data-review-sort]').forEach((other) => {
                other.classList.toggle('active', other === btn);
            });

            const list = section.querySelector('#reviewList');
            if (!list) return;
            list.innerHTML = reviewListHTML(sortReviewItems(REVIEW_STATE.reviews));
            bindReviewList(section);
        });
    });
};

/* ---------- FORM: BIND ---------- */

const bindReviewSection = (section) => {
    const form = section.querySelector('#reviewForm');

    section.querySelectorAll('.review-star-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            setReviewRating(section, parseInt(btn.dataset.star, 10));
        });
    });

    const input = section.querySelector('#reviewCommentInput');
    const counter = section.querySelector('#reviewCharCount');
    input?.addEventListener('input', () => {
        if (counter) counter.textContent = `${input.value.length}/500`;
    });

    const cameraInput = section.querySelector('#reviewCameraInput');
    const galleryInput = section.querySelector('#reviewGalleryInput');
    const photoField = section.querySelector('#reviewPhotoField');
    const photoGrid = section.querySelector('#reviewPhotoGrid');

    section.querySelector('#reviewCameraBtn')?.addEventListener('click', () => cameraInput?.click());
    section.querySelector('#reviewGalleryBtn')?.addEventListener('click', () => galleryInput?.click());

    const photoEmpty = section.querySelector('#reviewPhotoEmpty');
    const openGallery = () => galleryInput?.click();
    photoEmpty?.addEventListener('click', openGallery);
    photoEmpty?.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openGallery();
        }
    });

    cameraInput?.addEventListener('change', () => {
        addReviewPhotoFiles(section, cameraInput.files);
        cameraInput.value = '';
    });
    galleryInput?.addEventListener('change', () => {
        addReviewPhotoFiles(section, galleryInput.files);
        galleryInput.value = '';
    });

    photoGrid?.addEventListener('click', (event) => {
        const removeBtn = event.target.closest('[data-photo-remove]');
        if (removeBtn) {
            const index = parseInt(removeBtn.dataset.photoRemove, 10);
            const photo = REVIEW_STATE.photos[index];
            if (photo) {
                releasePhotoPreview(photo);
                REVIEW_STATE.photos.splice(index, 1);
            }
            showReviewPhotoError(section, '');
            renderReviewPhotos(section);
            return;
        }

        const tile = event.target.closest('.review-photo-tile');
        if (!tile) return;
        const index = Math.max(0, parseInt(tile.dataset.photoIndex, 10) || 0);
        const previews = REVIEW_STATE.photos.map(reviewPhotoSrc);
        openReviewPhoto(previews, index, 'Pratinjau foto ulasan');
    });

    // Tarik-lepas foto dari desktop.
    ['dragenter', 'dragover'].forEach(name => {
        photoField?.addEventListener(name, (event) => {
            event.preventDefault();
            photoField.classList.add('is-dragover');
        });
    });
    ['dragleave', 'drop'].forEach(name => {
        photoField?.addEventListener(name, (event) => {
            event.preventDefault();
            photoField.classList.remove('is-dragover');
        });
    });
    photoField?.addEventListener('drop', (event) => {
        addReviewPhotoFiles(section, event.dataTransfer?.files);
    });

    renderReviewPhotos(section);

    form?.addEventListener('submit', async (event) => {
        event.preventDefault();
        await submitReview(section, form);
    });

    bindReviewSort(section);
    bindReviewList(section);
};

/* ---------- SUBMIT ---------- */

const submitReview = async (section, form) => {
    if (REVIEW_STATE.submitting) return;

    const errorEl = form.querySelector('#reviewFormError');
    const photoErrorEl = section.querySelector('#reviewPhotoError');
    const submitBtn = form.querySelector('#reviewSubmitBtn');
    const comment = form.querySelector('#reviewCommentInput')?.value.trim() || '';
    const productId = REVIEW_STATE.productId;
    const defaultBtnHTML = submitBtn.innerHTML;

    const showError = (message) => {
        if (!errorEl) return;
        errorEl.textContent = message;
        errorEl.hidden = false;
    };

    errorEl.hidden = true;
    if (photoErrorEl) photoErrorEl.hidden = true;

    if (!REVIEW_STATE.selectedRating) {
        showError('Pilih jumlah bintang dulu ya.');
        return;
    }

    REVIEW_STATE.submitting = true;
    submitBtn.disabled = true;

    try {
        const photoPaths = [];
        const totalUploads = REVIEW_STATE.photos.filter((photo) => photo.file).length;
        let uploadedCount = 0;

        for (const photo of REVIEW_STATE.photos) {
            if (!photo.file) {
                if (photo.path) photoPaths.push(photo.path);
                continue;
            }

            uploadedCount += 1;
            submitBtn.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Mengunggah foto ${uploadedCount}/${totalUploads}...`;

            const formData = new FormData();
            formData.append('photo', photo.file);
            formData.append('context', 'review');

            const uploaded = await api('api/upload.php', {
                method: 'POST',
                body: formData,
                headers: {}
            });

            if (!uploaded.path) throw new Error('Foto gagal diunggah. Coba lagi.');
            photoPaths.push(uploaded.path);
        }

        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Menyimpan...';
        const data = await api('api/reviews.php', {
            method: 'POST',
            body: JSON.stringify({
                product_id: productId,
                rating: REVIEW_STATE.selectedRating,
                comment,
                photos: photoPaths
            })
        });

        resetReviewPhotos();
        applyReviewSummary(productId, data.summary);
        showToast(data.message || 'Ulasan tersimpan. Terima kasih!', 'success');
        if (data.reward) showReviewReward(data.reward);
        document.getElementById('standaloneReviewModal')?.remove();
        renderProducts();
        renderProductDetail(productId);
        window.updateReviewBadge?.({ notify: false });
    } catch (err) {
        showError(err.message || 'Gagal menyimpan ulasan.');
        submitBtn.disabled = false;
        submitBtn.innerHTML = defaultBtnHTML;
    } finally {
        REVIEW_STATE.submitting = false;
    }
};

/* ---------- HAPUS ---------- */

const deleteReview = async (reviewId) => {
    if (!reviewId) return;
    if (!confirm('Hapus ulasan ini?')) return;

    try {
        const productId = REVIEW_STATE.productId;
        const data = await api(`api/reviews.php?id=${reviewId}`, { method: 'DELETE' });
        applyReviewSummary(productId, data.summary);
        showToast('Ulasan dihapus.', 'info');
        renderProducts();
        renderProductDetail(productId);
    } catch (err) {
        showToast(err.message || 'Gagal menghapus ulasan.', 'error');
    }
};

/* ---------- MUAT ---------- */

const loadProductReviews = async (productId) => {
    const section = document.getElementById('reviewSection');
    if (!section) return;

    REVIEW_STATE.productId = productId;
    REVIEW_STATE.selectedRating = 0;
    REVIEW_STATE.reviews = [];
    REVIEW_STATE.sortMode = 'newest';
    resetReviewPhotos();
    section.innerHTML = `
        <div class="review-loading">
            <i class="fas fa-spinner fa-spin" aria-hidden="true"></i> Memuat ulasan...
        </div>`;

    try {
        const data = await api(`api/reviews.php?product_id=${productId}`);
        const current = document.getElementById('reviewSection');
        if (!current || REVIEW_STATE.productId !== productId) return;

        prepareReviewState(data);
        current.innerHTML = renderReviewSection(data);
        if (data.my_review) {
            setReviewRating(current, data.my_review.rating);
        }
        bindReviewSection(current);
    } catch (err) {
        const current = document.getElementById('reviewSection');
        if (current && REVIEW_STATE.productId === productId) {
            current.innerHTML = `
                <div class="review-error">
                    <i class="fas fa-triangle-exclamation" aria-hidden="true"></i>
                    ${escapeHTML(err.message || 'Gagal memuat ulasan.')}
                </div>`;
        }
    }
};
