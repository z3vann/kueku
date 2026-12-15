# Naskah Video Promosi KueKu

Video kartun 1 menit untuk Instagram Reels. Semua visual digambar
programatis mengikuti palet warna KueKu (`css/base.css`), narasi pria
Bahasa Indonesia, musik dan efek suara dibuat sintetis.

## Spesifikasi

| Item | Nilai |
|---|---|
| Durasi | 60,00 detik |
| Resolusi | 1080 x 1920 (9:16, Reels) |
| Frame rate | 30 fps |
| Video | H.264 High, yuv420p, CRF 19 |
| Audio | AAC 192 kbps, 48 kHz, stereo |
| Loudness | -14,2 LUFS, true peak -1,0 dBTP |
| Narasi | `id-ID-ArdiNeural` (pria), rate +6%, pitch +2 Hz |
| Musik | Progresi C–G–Am–F, 120 BPM, arpeggio + bass + perkusi |
| Efek suara | Pop antar-adegan, ping bintang, ding checkout, voucher |

## Timeline

| Waktu | Adegan | Narasi |
|---|---|---|
| 0:00–0:07 | Logo KueKu, maskot koki, kue lapis & klepon | "Kenalin, Kue Ku! Marketplace kue tradisional yang bikin kamu laper duluan." |
| 0:07–0:17 | Tiga kartu produk + produser rumahan | "Dari kue lapis, klepon, sampai nastar, semua ada di sini. Dibikin langsung sama produser rumahan asli Indonesia." |
| 0:17–0:27 | Alur belanja di ponsel: pilih, keranjang, voucher, checkout | "Mau cari kue buat acara? Tinggal pilih, masukin keranjang, pakai voucher, checkout. Beres!" |
| 0:27–0:35 | Dompet, ongkir gratis, paket dipecah per penjual | "Pembayaran gampang, ongkir gratis tiap toko, dan pesanan otomatis dipecah per penjual." |
| 0:35–0:45 | Kartu ulasan, 5 bintang, voucher hadiah | "Udah nyoba kuenya? Kasih rating bintang, tulis ulasan, unggah foto. Dapat voucher hadiah pula!" |
| 0:45–0:50 | Dasbor penjual: statistik, grafik, pesanan | "Penjual punya dasbor keren buat atur produk dan pesanan." |
| 0:50–1:00 | Logo penutup, tombol "Pesan Sekarang" | "Kue Ku, kue tradisional rasa juara. Pesan sekarang!" |

## Detail Produk di Video

| Produk | Harga (sesuai `kueku.sql`) |
|---|---|
| Kue Lapis | Rp 25.000 |
| Klepon | Rp 16.000 |
| Kue Nastar | Rp 35.000 |

Voucher yang ditampilkan: `KUEKU10` (diskon 10%).
Nama toko pada adegan pemecahan pesanan: Toko Bu Siti & Toko Bu Dewi,
mengikuti data produser pada database demo.

## Aset

- `promo/kueku-promo.mp4` — video final.
- `promo/cover-instagram.jpg` — cover/thumbnail 1080x1920.
- `promo/caption-instagram.md` — caption + hashtag siap tempel.

> Video ini dibuat khusus untuk promosi. Aplikasi aslinya tetap berupa
> project PHP + MySQL seperti dijelaskan pada README utama.

## QR & Barcode

- QR code (error correction H) muncul di adegan penutup dan di cover, mengarah ke
  https://github.com/z3vann/kueku dan sudah diuji terbaca decoder OpenCV.
- Kotak paket di adegan pembayaran diberi strip barcode dekoratif.
