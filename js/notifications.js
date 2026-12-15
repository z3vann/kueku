/* ============================================================
   KueKu - notifications.js | Badge lonceng & notifikasi rating
   Menandai pesanan yang sudah Selesai dan belum diberi rating.
   ============================================================ */

const REVIEW_NOTICE_KEY = 'kueku_review_notice_seen';
let reviewNotifTimer = null;

const readSeenNotices = () => {
    try {
        const raw = sessionStorage.getItem(REVIEW_NOTICE_KEY);
        const list = raw ? JSON.parse(raw) : [];
        return Array.isArray(list) ? list : [];
    } catch (e) {
        return [];
    }
};

const markNoticesSeen = (codes) => {
    try {
        const merged = [...new Set([...readSeenNotices(), ...codes])];
        sessionStorage.setItem(REVIEW_NOTICE_KEY, JSON.stringify(merged));
    } catch (e) {
        /* sessionStorage penuh / diblokir: abaikan */
    }
};

const ensureReviewNotifButton = () => {
    const headerActions = document.querySelector('.header-actions');
    if (!headerActions) return null;

    let btn = document.getElementById('reviewNotifBtn');
    if (btn) return btn;

    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'reviewNotifBtn';
    btn.className = 'icon-btn review-notif-btn';
    btn.setAttribute('aria-label', 'Notifikasi rating');
    btn.innerHTML = '<i class="fas fa-bell" aria-hidden="true"></i><span class="notif-badge" hidden>0</span>';

    const cartBtn = headerActions.querySelector('.cart-btn');
    if (cartBtn) headerActions.insertBefore(btn, cartBtn);
    else headerActions.appendChild(btn);

    btn.addEventListener('click', () => {
        if (typeof viewOrderHistory === 'function') viewOrderHistory();
        updateReviewBadge({ notify: false });
    });

    return btn;
};

const setReviewNotifCount = (count) => {
    const btn = document.getElementById('reviewNotifBtn');
    if (!btn) return;

    const n = Math.max(0, Number(count) || 0);
    btn.classList.toggle('has-notif', n > 0);

    const badge = btn.querySelector('.notif-badge');
    if (badge) {
        badge.hidden = n <= 0;
        badge.textContent = n > 9 ? '9+' : String(n);
    }
    btn.setAttribute('aria-label', n > 0
        ? `Notifikasi: ${n} pesanan menunggu rating`
        : 'Notifikasi rating');
};

const updateReviewBadge = async (options = {}) => {
    if (!currentUser || currentUser.role === 'producer') {
        setReviewNotifCount(0);
        return;
    }

    const btn = ensureReviewNotifButton();
    if (!btn) return;

    try {
        const data = await api('api/orders.php');
        const orders = data.orders || [];
        const pending = orders.filter((o) =>
            o.status === 'Selesai'
            && o.review
            && Array.isArray(o.review.pending_items)
            && o.review.pending_items.length > 0
        );

        setReviewNotifCount(pending.length);

        if (options.notify && pending.length) {
            const seen = new Set(readSeenNotices());
            const fresh = pending.filter((o) => !seen.has(o.order_code));
            if (fresh.length) {
                markNoticesSeen(fresh.map((o) => o.order_code));
                showToast(
                    `Pesanan #${fresh[0].order_code} selesai. Beri rating & foto untuk dapat voucher!`,
                    'info'
                );
            }
        }
    } catch (e) {
        setReviewNotifCount(0);
    }
};

const initReviewNotifications = () => {
    if (!document.querySelector('.header-actions')) return;

    ensureReviewNotifButton();
    updateReviewBadge({ notify: false });

    if (reviewNotifTimer) clearInterval(reviewNotifTimer);
    reviewNotifTimer = setInterval(() => updateReviewBadge({ notify: true }), 15000);

    // Beri waktu restoreSession selesai sebelum notifikasi pertama.
    setTimeout(() => updateReviewBadge({ notify: true }), 1500);
};

window.updateReviewBadge = updateReviewBadge;
window.initReviewNotifications = initReviewNotifications;
