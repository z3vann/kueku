/* ============================================================
   KueKu - algorithms.js
   Pencarian : Linear Search + Binary Search
   Pengurutan: Bubble, Insertion, Selection, Merge, Quick Sort
   Rekomendasi: skor rasa (taste score) + diversifikasi

   Catatan desain
   - Semua fungsi menerima `compare(a, b)` yang mengembalikan
     angka < 0, 0, atau > 0 (kontrak standar comparator).
   - Semua fungsi pengurutan TIDAK mengubah array asli (immutable)
     karena memakai salinan hasil `toArray()`.
   - Pencarian bersifat "manusiawi": tidak peka huruf besar/kecil,
     tidak peka tanda baca/diakritik, dan mencocokkan SEMUA kata
     (bukan hanya frasa utuh). Hasil diurutkan dari yang paling
     relevan, bukan urutan database.
   ============================================================ */

// ---------- HELPER INTERNAL ----------

// Salinan array yang aman: selalu mengembalikan array baru.
const toArray = (list) => (Array.isArray(list) ? list.slice() : []);

// Angka yang aman dari null/undefined/NaN.
const toNumber = (value) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
};

// Comparator default: naik berdasarkan nilai numerik.
const compareNumbers = (a, b) => toNumber(a) - toNumber(b);

// Buang diakritik (é → e, ñ → n) supaya ketikan pembeli tetap cocok.
const stripDiacritics = (value) => {
    const text = String(value ?? '');
    if (typeof text.normalize !== 'function') return text;
    return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
};

// Normalisasi teks: huruf kecil, tanpa diakritik, tanda baca → spasi.
// Contoh: "Kue Lapis Legit!" → "kue lapis legit".
const normalizeText = (value) => stripDiacritics(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// Pecah kueri menjadi kata kunci. Kata 1 huruf tetap dipakai
// (mis. "k" untuk mencari "kue"), tapi kata kosong dibuang.
const tokenize = (value) => normalizeText(value).split(' ').filter(Boolean);

// Label kategori aman meskipun core.js belum termuat (mis. unit test).
const categoryLabel = (category) => {
    if (typeof CATEGORY_LABELS !== 'undefined' && CATEGORY_LABELS) {
        return CATEGORY_LABELS[category] || category || '';
    }
    return category || '';
};

// Susun "jerami" pencarian dari semua kolom yang relevan.
const productHaystack = (product) => [
    product.name,
    product.producer,
    categoryLabel(product.category),
    product.category,
    product.description,
    product.badge
]
    .filter((part) => part !== null && part !== undefined && part !== '')
    .join(' ');

// ---------- ALGORITMA PENCARIAN ----------

// Linear Search: menelusuri daftar satu per satu dari awal.
// Kompleksitas: O(n) - tidak butuh data terurut.
// Versi ini memberi skor relevansi supaya hasil terasa "manusiawi":
// nama persis selalu di atas, lalu awalan nama, lalu kata kunci,
// lalu deskripsi. Semua kata kunci wajib muncul (AND).
const linearSearch = (list, keyword) => {
    const items = toArray(list);
    const query = normalizeText(keyword);
    if (!query) return items;

    const tokens = tokenize(query);
    if (!tokens.length) return items;

    const scored = [];

    items.forEach((product, index) => {
        if (!product) return;

        const haystack = normalizeText(productHaystack(product));
        if (!haystack) return;

        // Semua kata harus ada di suatu tempat pada produk.
        const missing = tokens.some((token) => !haystack.includes(token));
        if (missing) return;

        const name = normalizeText(product.name);
        const producer = normalizeText(product.producer);
        const category = normalizeText(`${categoryLabel(product.category)} ${product.category}`);
        const description = normalizeText(product.description);

        let score = 0;

        // Bonus besar untuk kecocokan nama, karena pembeli biasanya
        // mencari nama kue, bukan deskripsi.
        if (name === query) score += 120;
        else if (name.startsWith(query)) score += 60;
        else if (name.includes(query)) score += 35;

        tokens.forEach((token) => {
            if (name === token) score += 18;
            else if (name.startsWith(token)) score += 12;
            else if (name.includes(token)) score += 8;

            if (producer.includes(token)) score += 3;
            if (category.includes(token)) score += 3;
            if (description.includes(token)) score += 1;
        });

        // Semua kata ada di nama produk → hampir pasti yang dicari.
        if (tokens.every((token) => name.includes(token))) score += 15;

        // Produk tersedia sedikit diunggulkan; yang habis tetap muncul
        // (jangan sembunyikan informasi) tapi tidak mengalahkan yang ada.
        if (toNumber(product.stock) > 0) score += 2;
        score += Math.min(toNumber(product.sold), 500) / 500;
        score += Math.min(toNumber(product.rating), 5) / 10;

        scored.push({ product, score, index });
    });

    return mergeSort(
        scored,
        (a, b) => (b.score - a.score)
            || compareByName(a.product, b.product)
            || (a.index - b.index)
    ).map((entry) => entry.product);
};

// Binary Search generik: mencari pada daftar yang SUDAH terurut.
// Kompleksitas: O(log n). Mengembalikan indeks atau -1 bila tidak ada.
const binarySearch = (sortedList, target, compare = compareNumbers) => {
    const items = toArray(sortedList);
    let low = 0;
    let high = items.length - 1;

    while (low <= high) {
        // (low + high) >> 1 bisa overflow untuk indeks besar; pakai selisih.
        const mid = low + ((high - low) >> 1);
        const cmp = compare(items[mid], target);

        if (cmp === 0) return mid;
        if (cmp < 0) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
};

// Pencarian nama produk yang persis sama memakai Binary Search.
// Daftar diindeks per nama lalu diurutkan dengan Merge Sort (stabil)
// agar syarat binary search terpenuhi tanpa mengacak data asli.
const binarySearchByName = (list, name) => {
    const items = toArray(list).filter((item) => item && item.name != null);
    const target = normalizeText(name);
    if (!target || !items.length) return null;

    const compareName = (a, b) =>
        a.localeCompare(b, 'id', { sensitivity: 'base' });

    // Bungkus produk dengan kunci nama yang sudah dinormalisasi.
    const indexed = mergeSort(
        items.map((item) => ({ key: normalizeText(item.name), item })),
        (a, b) => compareName(a.key, b.key)
    );

    const position = binarySearch(
        indexed,
        target,
        (entry, wanted) => compareName(entry.key, wanted)
    );

    return position >= 0 ? indexed[position].item : null;
};

// ---------- ALGORITMA PENGURUTAN ----------

// Bubble Sort: menukar elemen berdampingan sampai data tertata.
// O(n^2), stabil, berhenti lebih awal bila tidak ada pertukaran.
const bubbleSort = (list, compare = compareNumbers) => {
    const arr = toArray(list);
    const n = arr.length;

    for (let i = 0; i < n - 1; i++) {
        let swapped = false;
        for (let j = 0; j < n - 1 - i; j++) {
            if (compare(arr[j], arr[j + 1]) > 0) {
                [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
                swapped = true;
            }
        }
        if (!swapped) break;
    }
    return arr;
};

// Insertion Sort: menyisipkan elemen ke posisi yang tepat satu per satu.
// O(n^2), stabil, cepat untuk data kecil atau hampir terurut.
const insertionSort = (list, compare = compareNumbers) => {
    const arr = toArray(list);

    for (let i = 1; i < arr.length; i++) {
        const key = arr[i];
        let j = i - 1;
        while (j >= 0 && compare(arr[j], key) > 0) {
            arr[j + 1] = arr[j];
            j--;
        }
        arr[j + 1] = key;
    }
    return arr;
};

// Selection Sort: memilih nilai paling ekstrem lalu menempatkannya di depan.
// O(n^2), tidak stabil, jumlah pertukaran paling sedikit.
const selectionSort = (list, compare = compareNumbers) => {
    const arr = toArray(list);
    const n = arr.length;

    for (let i = 0; i < n - 1; i++) {
        let extreme = i;
        for (let j = i + 1; j < n; j++) {
            if (compare(arr[j], arr[extreme]) < 0) extreme = j;
        }
        if (extreme !== i) [arr[i], arr[extreme]] = [arr[extreme], arr[i]];
    }
    return arr;
};

// Merge Sort: bagi dua, urutkan tiap bagian, lalu gabungkan.
// O(n log n), stabil - dipakai untuk rating agar urutan seri tetap konsisten.
const mergeSort = (list, compare = compareNumbers) => {
    const arr = toArray(list);
    if (arr.length <= 1) return arr;

    const mid = arr.length >> 1;
    const left = mergeSort(arr.slice(0, mid), compare);
    const right = mergeSort(arr.slice(mid), compare);

    const merged = [];
    let i = 0;
    let j = 0;

    while (i < left.length && j < right.length) {
        // `<= 0` mempertahankan urutan kiri lebih dulu → stabil.
        if (compare(left[i], right[j]) <= 0) merged.push(left[i++]);
        else merged.push(right[j++]);
    }
    while (i < left.length) merged.push(left[i++]);
    while (j < right.length) merged.push(right[j++]);

    return merged;
};

// Quick Sort: pivot median-of-three, partisi in-place, rekursi di sisi kecil.
// O(n log n) rata-rata, O(n^2) kasus terburuk.
const quickSort = (list, compare = compareNumbers) => {
    const arr = toArray(list);

    // Urutkan arr[lo], arr[mid], arr[hi] lokal, kembalikan indeks median.
    const medianOfThree = (lo, hi) => {
        const mid = lo + ((hi - lo) >> 1);
        if (compare(arr[lo], arr[mid]) > 0) [arr[lo], arr[mid]] = [arr[mid], arr[lo]];
        if (compare(arr[mid], arr[hi]) > 0) [arr[mid], arr[hi]] = [arr[hi], arr[mid]];
        if (compare(arr[lo], arr[mid]) > 0) [arr[lo], arr[mid]] = [arr[mid], arr[lo]];
        return mid;
    };

    const partition = (lo, hi) => {
        const pivotIndex = medianOfThree(lo, hi);
        [arr[pivotIndex], arr[hi]] = [arr[hi], arr[pivotIndex]];

        const pivot = arr[hi];
        let store = lo;

        for (let i = lo; i < hi; i++) {
            if (compare(arr[i], pivot) < 0) {
                [arr[i], arr[store]] = [arr[store], arr[i]];
                store++;
            }
        }
        [arr[store], arr[hi]] = [arr[hi], arr[store]];
        return store;
    };

    const sortRange = (lo, hi) => {
        while (lo < hi) {
            const pivot = partition(lo, hi);
            // Rekursi hanya pada bagian yang lebih kecil agar stack dangkal.
            if (pivot - lo < hi - pivot) {
                sortRange(lo, pivot - 1);
                lo = pivot + 1;
            } else {
                sortRange(pivot + 1, hi);
                hi = pivot - 1;
            }
        }
    };

    sortRange(0, arr.length - 1);
    return arr;
};

// ---------- PEMILIH ALGORITMA ----------

// Setiap opsi pengurutan memakai algoritma berbeda agar mudah dibandingkan.
// `complexity` dipakai untuk tooltip/label di UI.
const SORT_ALGORITHMS = {
    'price-asc':  { name: 'Insertion Sort', complexity: 'O(n²) · stabil', stable: true },
    'price-desc': { name: 'Insertion Sort', complexity: 'O(n²) · stabil', stable: true },
    'rating':     { name: 'Merge Sort',     complexity: 'O(n log n) · stabil', stable: true },
    'sold':       { name: 'Selection Sort', complexity: 'O(n²) · tidak stabil', stable: false },
    'name':       { name: 'Quick Sort',     complexity: 'O(n log n) rata-rata', stable: false },
    'default':    { name: 'Urutan database', complexity: 'O(1) · tanpa pengurutan', stable: true }
};

// Info lengkap algoritma untuk sebuah opsi pengurutan.
const sortAlgorithmInfo = (sortKey) => SORT_ALGORITHMS[sortKey] || SORT_ALGORITHMS.default;

// Nama algoritma saja (kompatibel dengan README & console demo).
const sortAlgorithmName = (sortKey) => sortAlgorithmInfo(sortKey).name;

// Comparator nama produk yang konsisten (A→Z, tidak peka huruf besar/kecil).
const compareByName = (a, b) =>
    String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'id', { sensitivity: 'base' });

// Peta comparator per opsi pengurutan. Setiap comparator punya
// tie-breaker supaya hasil selalu deterministik (tidak "loncat-loncat"
// saat dua produk punya harga/rating yang sama).
const SORT_COMPARATORS = {
    'price-asc': (a, b) => (toNumber(a?.price) - toNumber(b?.price)) || compareByName(a, b),
    'price-desc': (a, b) => (toNumber(b?.price) - toNumber(a?.price)) || compareByName(a, b),
    // Rating menurun memakai rata-rata Bayesian: produk dengan satu
    // ulasan 5 bintang tidak mengalahkan produk dengan banyak ulasan 4,7.
    // Bila skor masih seri, jumlah ulasan terbanyak lebih dulu.
    'rating': (a, b) => (bayesianRating(b?.rating, b?.reviews) - bayesianRating(a?.rating, a?.reviews))
        || (toNumber(b?.reviews) - toNumber(a?.reviews))
        || compareByName(a, b),
    'sold': (a, b) => (toNumber(b?.sold) - toNumber(a?.sold))
        || (toNumber(b?.rating) - toNumber(a?.rating))
        || compareByName(a, b),
    'name': compareByName
};

// Peta algoritma pengurutan per opsi.
const SORT_RUNNERS = {
    'price-asc': insertionSort,
    'price-desc': insertionSort,
    'rating': mergeSort,
    'sold': selectionSort,
    'name': quickSort
};

// Urutkan daftar produk sesuai pilihan pengguna.
const sortProducts = (list, sortKey) => {
    const runner = SORT_RUNNERS[sortKey];
    const compare = SORT_COMPARATORS[sortKey];

    // Opsi tidak dikenal → kembalikan salinan tanpa mengubah data asli.
    if (!runner || !compare) return toArray(list);
    return runner(list, compare);
};

// ---------- REKOMENDASI PRODUK ----------
//
// Skor rekomendasi dibuat seperti cara orang memilih kue:
// rating dipercaya bila ulasannya banyak (Bayesian average), laris
// dihitung dengan skala log supaya produk 1.000 terjual tidak
// menenggelamkan yang 50 terjual, kategori favorit pembeli diberi
// bobot, dan stok habis tidak pernah direkomendasikan.
// Hasil akhir didiversifikasi supaya tidak dikuasai satu produsen.

const bayesianRating = (rating, reviews, prior = 4.2, weight = 8) => {
    const r = Math.max(0, Math.min(5, toNumber(rating)));
    const n = Math.max(0, toNumber(reviews));
    return ((r * n) + (prior * weight)) / (n + weight);
};

// `profile` bisa berisi wishlist & cart (array id produk).
const rankRecommendations = (list, options = {}) => {
    const products = toArray(list).filter((p) => p && p.id != null);
    if (!products.length) return [];

    const limit = Math.max(1, Math.floor(toNumber(options.limit) || 4));
    const offset = Math.max(0, Math.floor(toNumber(options.offset) || 0));
    const wishlist = new Set((options.wishlist || []).map((id) => parseInt(id, 10)));
    const cart = new Set((options.cart || []).map((id) => parseInt(id, 10)));

    const byId = new Map(products.map((p) => [p.id, p]));
    const favoriteCategories = new Set();
    const cartCategories = new Set();

    wishlist.forEach((id) => {
        const p = byId.get(id);
        if (p?.category) favoriteCategories.add(p.category);
    });
    cart.forEach((id) => {
        const p = byId.get(id);
        if (p?.category) cartCategories.add(p.category);
    });

    const maxSold = Math.max(1, ...products.map((p) => Math.max(0, toNumber(p.sold))));

    // Dua putaran: produk stok tersedia dulu. Bila seluruh katalog
    // habis, rekomendasi tetap tampil (jujur, bukan kosong).
    const available = products.filter((p) => toNumber(p.stock) > 0);
    const pool = available.length ? available : products;

    const scored = pool.map((product, index) => {
        const rating = bayesianRating(product.rating, product.reviews);
        const popularity = Math.log1p(Math.max(0, toNumber(product.sold))) / Math.log1p(maxSold);
        const favorite = product.category && favoriteCategories.has(product.category);
        const inCart = product.category && cartCategories.has(product.category);

        let score = 0;
        score += rating * 2.2;                    // 0 – 11
        score += popularity * 2.4;                // 0 – 2.4
        score += favorite ? 1.6 : 0;
        score += inCart ? 0.9 : 0;
        score += product.badge ? 0.35 : 0;
        score += Math.min(toNumber(product.stock), 50) / 100; // 0 – 0.5
        // Produk baru (id lebih besar) diberi dorongan tipis supaya
        // katalog tidak selalu menampilkan empat produk yang sama.
        score += index / Math.max(1, pool.length) * 0.25;

        return { product, score, index };
    });

    const ranked = mergeSort(
        scored,
        (a, b) => (b.score - a.score)
            || (toNumber(b.product.rating) - toNumber(a.product.rating))
            || compareByName(a.product, b.product)
            || (a.index - b.index)
    ).map((entry) => entry.product);

    // Diversifikasi dua putaran:
    // 1) satu produk per produsen dulu → tampilan terasa menjelajah;
    // 2) bila slot masih ada, izinkan produsen kedua;
    // 3) sisanya masuk cadangan (katalog kecil tetap penuh).
    const picked = [];
    const pickedSet = new Set();
    const perProducer = new Map();

    const fillWithCap = (cap) => {
        ranked.forEach((product) => {
            if (picked.length >= limit || pickedSet.has(product)) return;
            const key = String(product.producer || product.producer_id || 'lainnya');
            const count = perProducer.get(key) || 0;
            if (count < cap) {
                picked.push(product);
                pickedSet.add(product);
                perProducer.set(key, count + 1);
            }
        });
    };

    fillWithCap(1);
    if (picked.length < limit) fillWithCap(2);

    const overflow = ranked.filter((product) => !pickedSet.has(product));

    // Bila sudah cukup produk beragam, pakai hasil beragam itu saja.
    // Bila katalog kecil, lengkapi dengan sisa produk.
    const ordered = picked.length >= limit
        ? picked
        : [...picked, ...overflow];

    // Rotasi deterministik: "Segarkan" memutar daftar, bukan mengacak,
    // supaya pembeli masih melihat urutan yang masuk akal.
    const start = ordered.length ? offset % ordered.length : 0;
    const rotated = [...ordered.slice(start), ...ordered.slice(0, start)];

    return rotated.slice(0, limit);
};
