# KueKu — Marketplace Kue Tradisional

Aplikasi web **marketing & marketplace kue tradisional** dengan
**PHP + MySQL (phpMyAdmin/Laragon)** dan frontend HTML/CSS/JavaScript murni.

---

## 1. Prasyarat

| Kebutuhan | Keterangan |
|---|---|
| Laragon | Sudah terpasang (Apache/Nginx + MySQL 8 + PHP 8 + phpMyAdmin) |
| PHP 8.1+ | Modul `pdo_mysql` aktif (bawaan Laragon) |
| Browser | Chrome/Edge/Firefox terbaru |

---

## 2. Menyiapkan Database (phpMyAdmin Laragon)

1. Buka **Laragon** → klik **Start All** (pastikan **MySQL** berstatus menyala).
2. Buka **phpMyAdmin** → `http://localhost/phpmyadmin`
3. Klik tab **Import** → **Choose File** → pilih file `kueku.sql` di folder ini
4. klik **Go / Import**.
5. Selesai — database **kueku** berisi 10 tabel:
   `producers`, `users`, `products`, `vouchers`, `orders`, `order_items`, `reviews`,
   `review_photos`, `refund_requests`, `review_rewards` beserta data awal
   (12 produk, 4 produser, 9 akun, 4 voucher, 29 ulasan).

> Alternatif tanpa phpMyAdmin (Terminal/ CMD):
> ```
> cd "C:\laragon\bin\mysql\mysql-8.0.30-winx64\bin"
> mysql -u root < "C:\path\ke\projek\kueku.sql"
> ```
>
> **Database yang sudah pernah di-import:** jalankan sekali `reviews.sql` di phpMyAdmin
> (atau `mysql -u root kueku < reviews.sql`) untuk menambah tabel ulasan, kolom
> `reviews.photo`, tabel galeri `review_photos` (maks. 3 foto per ulasan), dan
> akun pembeli demo.
>
> **Untuk fitur voucher hadiah rating:** jalankan sekali `rewards.sql`
> (atau `mysql -u root kueku < rewards.sql`). Skrip ini menambah kolom
> `vouchers.owner_user_id` dan tabel `review_rewards`.
---

## 3. Menjalankan Program

**Cara A — Laragon (disarankan):**
1. Salin seluruh folder projek ini ke `C:\laragon\www\kueku`
2. Buka `http://localhost/kueku`

**Cara B — PHP bawaan (tanpa Apache):**
```
cd "C:\...\projek bu wardah 11\projek bu wardah 11"
php -S localhost:8000
```
lalu buka `http://localhost:8000`

> **Penting:** program berjalan lewat server PHP — jangan dibuka dengan klik
> dua kali `index.html` (file://), karena API PHP tidak akan jalan.

---

## 4. Akun Demo

| Peran | Email | Password |
|---|---|---|
| Admin | `fatin@kueku.com` | `fatin123` |
| Produser | `siti@kueku.com` | `siti123` |
| Produser | `dewi@kueku.com` | `dewi123` |
| Produser | `rina@kueku.com` | `rina123` |
| Produser | `lilis@kueku.com` | `lilis123` |
| Pembeli | `budi@kueku.com` | `buyer123` |
| Pembeli | `ani@kueku.com` | `buyer123` |
| Pembeli | `rudi@kueku.com` | `buyer123` |
| Pembeli | `sari@kueku.com` | `buyer123` |

Voucher aktif: `KUEKU10` (diskon 10%) · `KUEKU20` (20% min. Rp100.000) ·
`ONGKIRGRATIS` · `HEMAT50` (potong Rp50.000 min. Rp150.000)

---

## 5. Struktur Folder

```
projek bu wardah 11/
├── index.html            → Halaman utama (UI, semantic + ARIA)
├── kueku.sql             → Schema & data awal database
├── rewards.sql           → Migrasi kolom voucher pemilik + tabel review_rewards
├── css/                  → Gaya dipecah per lapisan (urutan cascade dijaga)
│   ├── base.css          → Variabel tema, reset, tipografi, tombol
│   ├── layout.css        → Header, hero, section, produk, footer, cart, modal
│   ├── components.css    → Role pendaftaran, pembayaran, toolbar, voucher, riwayat
│   ├── polish.css        → Lapisan warna & penyempurnaan UI
│   ├── marketing.css     → Promo bar, section marketing (keunggulan, promo, testimoni, FAQ)
│   ├── motion.css        → Animasi reveal & prefers-reduced-motion
│   ├── widgets.css       → Status DB, skeleton, user badge, help, form upload
│   ├── accessibility.css → Skip link, fokus keyboard, kontras, panel tersembunyi
│   └── refine.css        → Lapisan akhir: token warna AA, fokus dua lapis, tipografi editorial
├── js/                   → Logika frontend dipecah per modul (urutan load dijaga)
│   ├── core.js           → State, storage, helper API, DOM, utilitas, fokus modal
│   ├── algorithms.js     → Linear Search + Bubble/Insertion/Selection/Quick Sort
│   ├── auth.js           → Login, register, logout, badge & menu akun
│   ├── cart.js           → Keranjang belanja & daftar favorit
│   ├── catalog.js        → Render produk/produser, filter, rekomendasi, detail
│   ├── reviews.js        → Rating bintang, ulasan, foto (kamera/galeri), modal hadiah voucher
│   ├── checkout.js       → Voucher, metode bayar, checkout, ETA & riwayat pesanan
│   ├── notifications.js  → Badge lonceng & notifikasi rating pesanan Selesai
│   ├── help.js           → Bantuan (FAQ) & form upload produk (drag & drop)
│   ├── marketing.js      → Promo bar, kartu voucher, newsletter, FAQ accordion
│   └── app.js            → Bootstrap data, event, scroll, animasi & inisialisasi
├── config/
│   ├── database.php      → Koneksi PDO (host, user, password Laragon)
│   └── order_status.php  → Helper status & ETA pesanan (dipakai beberapa API)
└── api/
    ├── health.php        → Cek status koneksi database (indikator di UI)
    ├── auth.php          → Login, register, logout, session
    ├── products.php      → Daftar/tambah/hapus produk
    ├── upload.php        → Upload foto produk (multipart, maks 2 MB)
    ├── producers.php     → Daftar produser
    ├── vouchers.php      → Validasi voucher saat checkout
    └── orders.php        → Checkout (pecah order per penjual) & riwayat pesanan (ETA + status kupon hadiah)
```

---

## 6. Koneksi Database

Konfigurasi di `config/database.php` (default Laragon):

```php
DB_HOST = '127.0.0.1'
DB_PORT = 3306
DB_NAME = 'kueku'
DB_USER = 'root'
DB_PASS = ''          // password kosong bawaan Laragon
```

---

## 7. Fitur Program

- **Halaman marketing** — promo bar berjalan, hero dengan chip kepercayaan,
  section keunggulan, promo & voucher (dari database), cara belanja 3 langkah,
  testimoni, FAQ accordion, newsletter, serta footer metode pembayaran
- **Katalog produk** — filter kategori (basah/kering/goreng/favorit), pencarian,
  pengurutan (Bubble, Insertion, Selection, Merge, Quick Sort) + Binary Search, detail produk
- **Keranjang & checkout** — voucher dari database, gratis ongkir per toko min. 3 item,
  pembayaran sekali dengan pesanan dipecah otomatis per penjual ke tabel `orders`,
  9 metode pembayaran (simulasi)
- **Riwayat pesanan** — timeline status otomatis Diproses → Dikirim → Selesai
  lengkap dengan hitung mundur/ETA di setiap kartu pesanan
- **Rating & foto ulasan** — pembeli dapat memberi bintang, menulis ulasan, dan
  menambahkan maks. 3 foto barang: langsung dari kamera ponsel, galeri, atau
  tarik-lepas di desktop. Foto dikecilkan otomatis di browser (JPG/PNG/WebP),
  tampil sebagai galeri di daftar ulasan, dan bisa dibuka dalam lightbox
  dengan navigasi antar-foto
- **Notifikasi & voucher rating** — badge lonceng di header dan banner CTA saat
  pesanan Selesai; memberi rating pertama pada pesanan Selesai menerbitkan
  satu voucher hadiah unik (diskon 10%, milik pembeli tersebut) yang langsung
  bisa dipakai saat checkout
- **Upload produk mudah** — drag & drop foto (JPG/PNG/WebP, maks 2 MB) dengan
  preview, kartu kategori, dan isian harga/stok yang lebih jelas
- **Dashboard penjual** — hero toko, kartu statistik berwarna, pencarian/filter
  produk, tab status pesanan, dan ringkasan pengembalian
- **Autentikasi** — register/login/logout (bcrypt), sesi bertahan setelah reload
- **Produser** — upload & hapus produk sendiri
- **Rating & ulasan pembeli** - pembeli login bisa memberi 1-5 bintang + komentar
  dan maks. 3 foto barang, satu ulasan per produk (bisa diubah), ringkasan rating
  tertimbang & distribusi bintang, urutan "Terbaru / Paling membantu",
  badge pembelian terverifikasi, serta hapus ulasan sendiri (admin boleh semua)
- **Pesan error ramah** — koneksi gagal / halaman dibuka dari `file://`
  ditampilkan dengan petunjuk Bahasa Indonesia, bukan pesan teknis mentah
- **Aksesibilitas** — skip link, semantic HTML + ARIA (dialog, aria-pressed,
  aria-live), fokus keyboard terkunci di modal, kontras WCAG AA,
  dukungan `prefers-reduced-motion`

---

## 8. Kredit Foto Produk

Foto kue di `img/products/` diambil dari **Wikimedia Commons** (lisensi bebas),
bukan emoji. Daftar lengkap juga ada di `_photo_credits.txt`.

| File | Sumber (Commons) | Penulis | Lisensi |
|---|---|---|---|
| `kue-lapis.jpg` | File:Kue Lapis.jpg | Shitadevi | CC BY-SA 4.0 |
| `kue-lumpur.jpg` | File:Kue Lumpur.jpg | Lyonerov | CC BY-SA 4.0 |
| `kue-bugis.jpg` | File:Kue bugis.JPG | Midori | CC BY 3.0 |
| `putri-salju.jpg` | File:Kue putri salju.JPG | Sakurai Midori | CC BY 3.0 |
| `kue-nastar.jpg` | File:Tat nanas (Pineapple tart) 20230425 084201.jpg | Wiki Farazi | CC0 |
| `kue-semprong.jpg` | File:Kue semprong.jpg | Midori | CC BY-SA 3.0 |
| `kue-cubit.jpg` | File:Kue cubit.jpg | Serenity | CC BY-SA 3.0 |
| `pisang-goreng.jpg` | File:Sepiring Pisang Goreng.jpg | Indonesiagood | CC BY 4.0 |
| `kue-klepon.jpg` | File:Klepon Khas Tulungagung.jpg | Robijuniarta | CC BY-SA 4.0 |
| `kue-semprit.jpg` | File:Kue semprit.jpg | Wiwik P | CC BY 4.0 |
| `kue-pancong.jpg` | File:Kue pancong di pasar Rantepao.JPG | Midori | CC BY 3.0 |
| `bolu-gulung.jpg` | File:Bolu Gulung Semarang.JPG | Midori | CC BY 3.0 |

Avatar produser memakai monogram inisial (SVG), bukan foto orang.

> Database lama yang kolom `image`-nya masih berisi emoji: jalankan
> `update-images.sql` sekali di phpMyAdmin — foto & pembersihan data uji
> ikut dikerjakan skrip itu.

---

## 9. Algoritma & Rating Pembeli

### Algoritma (js/algorithms.js)

| Algoritma | Dipakai untuk | Kompleksitas |
|---|---|---|
| Linear Search | Pencarian kata kunci multi-kata (nama, produser, kategori, deskripsi) dengan skor relevansi | O(n) |
| Binary Search | Pencarian nama produk yang persis sama (data diurutkan dulu) | O(log n) |
| Bubble Sort | Referensi dasar pengurutan (early-exit bila sudah terurut) | O(n^2) |
| Insertion Sort | Urutkan harga terendah / tertinggi | O(n^2), stabil |
| Selection Sort | Urutkan produk paling laris | O(n^2) |
| Merge Sort | Urutkan rating tertinggi + rekomendasi (stabil, seri diurutkan ulasan terbanyak) | O(n log n) |
| Quick Sort | Urutkan nama A-Z (pivot median-of-three, in-place) | O(n log n) rata-rata |

Pencarian bersifat **manusiawi**: tidak peka huruf besar/kecil, tanda baca, atau
diakritik, semua kata kunci harus cocok (mis. `lapis kue` tetap menemukan
"Kue Lapis"), dan hasil diurutkan dari yang paling relevan. Rekomendasi memakai
skor rasa (rating Bayesian + penjualan log + kategori favorit/keranjang),
menyembunyikan stok habis, dan mendiversifikasi produsen.

Algoritma yang sedang dipakai tampil sebagai label kecil di samping dropdown **Urutkan**.
Untuk demo di konsol browser: `KueKu.algorithms.mergeSort(KueKu.products, (a,b)=>b.rating-a.rating)`,
`KueKu.algorithms.binarySearchByName(KueKu.products, "Kue Lapis")`, atau
`KueKu.recommend()`.

### Rating & ulasan

- Tabel baru: `reviews` (`product_id`, `user_id`, `user_name`, `rating` 1-5,
  `comment` maks. 500 karakter, `verified_purchase`, `created_at`) dan
  `review_photos` untuk galeri foto (maks. 3 foto per ulasan).
- Satu pembeli hanya punya satu ulasan per produk; kirim ulang = memperbarui ulasan.
- Foto barang bisa diambil langsung dari kamera ponsel, dipilih dari galeri, atau
  ditarik-lepas di desktop. Foto dikecilkan otomatis di browser (maks. sisi 1600 px,
  JPEG ±2 MB) sehingga foto kamera 4–8 MB tetap bisa diunggah tanpa gagal.
- Rating memakai algoritma **manusiawi**:
  - rata-rata Bayesian (prior 4.2, bobot keyakinan 4) supaya satu ulasan baru tidak
    langsung membuat skor sempurna;
  - pembelian terverifikasi berbobot 1,3× pembelian biasa;
  - ulasan lama memudar dengan half-life 180 hari (batas bawah 0,45) karena rasa
    produk bisa berubah dari waktu ke waktu;
  - distribusi bintang dan jumlah ulasan tetap ditampilkan apa adanya, ditambah
    jumlah pembelian terverifikasi dan jumlah ulasan berfoto.
- Daftar ulasan bisa diurutkan **Terbaru** atau **Paling membantu** (ulasan berfoto,
  terverifikasi, dan bercerita lengkap tampil lebih dulu).
- Rata-rata dan jumlah ulasan di tabel `products` dihitung ulang otomatis setiap
  ada ulasan baru, perubahan, atau penghapusan (`api/reviews.php`).
- Produser tidak bisa menilai produk miliknya sendiri.
- Badge **Pembelian terverifikasi** muncul bila pembeli punya pesanan berstatus
  `Selesai` yang berisi produk tersebut.

| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `api/reviews.php?product_id=N` | Ringkasan rating tertimbang, distribusi bintang, daftar ulasan + galeri foto |
| POST | `api/reviews.php` | Simpan/ubah ulasan + maks. 3 foto (wajib login) |
| DELETE | `api/reviews.php?id=N` | Hapus ulasan sendiri beserta foto (admin boleh semua) |

File baru: `reviews.sql`, `api/reviews.php`, `js/reviews.js`.
Jika database sudah pernah di-import, cukup jalankan `reviews.sql` sekali.

---

## 10. Video Promosi Instagram

Folder `promo/` berisi video kartun 1 menit (1080x1920, 30 fps) dengan
narasi pria Bahasa Indonesia untuk Instagram Reels.

| Berkas | Isi |
|---|---|
| `promo/kueku-promo.mp4` | Video final 60 detik, H.264 + AAC |
| `promo/cover-instagram.jpg` | Cover/thumbnail 1080x1920 |
| `promo/naskah-promo.md` | Naskah narasi + timeline adegan |
| `promo/caption-instagram.md` | Caption & hashtag siap tempel |

Alur cerita: kenalan KueKu - katalog kue rumahan - pilih/keranjang/voucher/checkout
- pembayaran & ongkir gratis - rating + voucher hadiah - dashboard penjual
- ajakan pesan sekarang.

Video memakai palet warna dan data produk dari project ini (Kue Lapis
Rp25.000, Klepon Rp16.000, Kue Nastar Rp35.000, voucher `KUEKU10`).
QR code di akhir video dan di cover mengarah ke https://github.com/z3vann/kueku.
