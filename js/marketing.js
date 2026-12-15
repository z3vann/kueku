/* ============================================================
   KueKu - marketing.js | Promo bar, kartu voucher, newsletter, FAQ
   ============================================================ */

// ---------- PROMO & VOUCHER ----------
const voucherTypeLabel = (v) => {
    if (v.type === 'percent') return 'Voucher Diskon';
    if (v.type === 'flat') return 'Voucher Potongan';
    return 'Voucher Ongkir';
};

const voucherValueLabel = (v) => {
    if (v.type === 'percent') return `${v.value}%`;
    if (v.type === 'flat') return formatPrice(v.value);
    return 'Gratis';
};

const voucherDescLabel = (v) => {
    if (v.type === 'percent') {
        return `Potongan ${v.value}% semua produk${v.min ? ` · min. belanja ${formatPrice(v.min)}` : ' · tanpa minimal belanja'}`;
    }
    if (v.type === 'flat') {
        return `Potongan ${formatPrice(v.value)} untuk belanja min. ${formatPrice(v.min)}`;
    }
    return 'Bebas ongkos kirim untuk minimal 3 item dari toko yang sama';
};

// Promo publik: kode voucher TIDAK ditampilkan ke pembeli
const renderPromoVouchers = () => {
    const grid = document.getElementById('voucherGrid');
    if (!grid) return;

    const isAdmin = currentUser && currentUser.role === 'admin';
    if (!isAdmin || !Object.keys(VOUCHERS).length) {
        grid.innerHTML = `
            <div class="voucher-empty">
                <i class="fas fa-ticket-alt" aria-hidden="true"></i>
                Kode promo hanya dibagikan ke pelanggan terpilih lewat WhatsApp atau pesan langsung.
            </div>`;
        return;
    }

    // Hanya admin melihat daftar kode (internal)
    const codes = Object.keys(VOUCHERS);
    grid.innerHTML = codes.map((code) => {
        const v = VOUCHERS[code];
        return `
            <article class="voucher-card">
                <span class="voucher-type">${escapeHTML(voucherTypeLabel(v))}</span>
                <strong class="voucher-value">${escapeHTML(voucherValueLabel(v))}</strong>
                <p class="voucher-desc">${escapeHTML(voucherDescLabel(v))}</p>
                <div class="voucher-footer">
                    <button type="button" class="voucher-code" data-code="${escapeHTML(code)}"
                            title="Salin kode ${escapeHTML(code)}">${escapeHTML(code)}</button>
                    <span class="voucher-meta"><i class="fas fa-copy" aria-hidden="true"></i> Klik kode untuk salin</span>
                </div>
            </article>`;
    }).join('');
};

// Salin ke clipboard: Clipboard API lebih dulu, fallback ke textarea lama
const copyTextToClipboard = async (text) => {
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch (e) { /* lanjut ke fallback */ }

    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    } catch (e) {
        return false;
    }
};

// ---------- NEWSLETTER ----------
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const resetNewsletterNote = () => {
    const note = document.getElementById('newsletterNote');
    if (!note || !note.classList.contains('is-success')) return;
    note.classList.remove('is-success');
    note.innerHTML = '<i class="fas fa-lock" aria-hidden="true"></i> Email kamu aman dan tidak dibagikan ke pihak lain.';
};

const initNewsletter = () => {
    const form = document.getElementById('newsletterForm');
    const input = document.getElementById('newsletterEmail');
    const note = document.getElementById('newsletterNote');
    if (!form || !input) return;

    input.addEventListener('input', resetNewsletterNote);

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = input.value.trim();

        if (!EMAIL_PATTERN.test(email)) {
            showToast('Masukkan alamat email yang valid, contoh nama@email.com', 'error');
            input.focus();
            return;
        }

        showToast(`Terima kasih! Promo terbaik akan kami kirim ke ${email}`, 'success');
        if (note) {
            note.classList.add('is-success');
            note.innerHTML = '<i class="fas fa-circle-check" aria-hidden="true"></i> Berlangganan aktif — nantikan email promo mingguan dari KueKu.';
        }
        form.reset();
    });
};

// ---------- FAQ (satu jawaban terbuka dalam satu waktu) ----------
const initFaqAccordion = () => {
    const items = [...document.querySelectorAll('#faqList .faq-item')];
    if (!items.length) return;
    items.forEach((item) => {
        item.addEventListener('toggle', () => {
            if (!item.open) return;
            items.forEach((other) => {
                if (other !== item) other.open = false;
            });
        });
    });
};

// ---------- PROMO BAR ----------
const initPromoBar = () => {
    const track = document.getElementById('promoBarTrack');
    if (!track || !track.children.length) return;
    const items = [...track.children];
    let index = 0;

    // Layar kecil hanya menampilkan satu pesan; pesan bergantian tiap 4 detik
    const sync = () => {
        if (window.innerWidth > 768) {
            items.forEach((el) => { el.style.display = ''; });
            return;
        }
        items.forEach((el, i) => {
            el.style.display = i === index ? 'inline-flex' : 'none';
        });
    };

    sync();
    setInterval(() => {
        if (window.innerWidth > 768) return;
        index = (index + 1) % items.length;
        sync();
    }, 4000);
    window.addEventListener('resize', sync);
};

// ---------- INIT ----------
const initMarketing = () => {
    // Data voucher datang dari database lewat bootstrap(); skeleton tetap
    // tampil sampai berhasil dimuat, jangan tampilkan "belum ada voucher".
    if (Object.keys(VOUCHERS).length) renderPromoVouchers();

    document.getElementById('voucherGrid')?.addEventListener('click', async (e) => {
        const btn = e.target.closest('.voucher-code');
        if (!btn) return;
        const code = btn.dataset.code || btn.textContent.trim();
        const ok = await copyTextToClipboard(code);
        showToast(ok ? `Kode ${code} berhasil disalin` : `Gagal menyalin, salin manual: ${code}`, ok ? 'success' : 'error');
    });

    initNewsletter();
    initFaqAccordion();
    initPromoBar();
};

document.addEventListener('DOMContentLoaded', initMarketing);
