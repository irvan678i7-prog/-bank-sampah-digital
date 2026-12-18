# Panduan Setup Bank Sampah Digital — SMA Muhammadiyah Al-Ghifari (versi 6)

Aplikasi ini terdiri dari tiga bagian, semuanya memakai layanan gratis:

| Bagian | Layanan | Isi folder |
|---|---|---|
| Database dan login | Supabase | `supabase/schema.sql`, `supabase/admin-pertama.sql` |
| Fungsi kelola pengguna (khusus admin) | Supabase Edge Functions | `supabase/functions/kelola-pengguna/index.ts` |
| Tampilan aplikasi | Cloudflare Pages | `web/` |

Perkiraan waktu setup: 45–60 menit. Cukup pakai laptop dan browser, tidak perlu memasang program apa pun.

> **Mau mencoba dulu?** Buka `web/index.html` di Chrome laptop. Aplikasi berjalan dalam **mode demo** dengan akun contoh:
> - Siswa: NIS `240001`, kata sandi `240001` (di halaman login ada tombol untuk mengisi akun demo otomatis)
> - Admin: `admin@demo.id` / `admin123`
> - Petugas: `petugas@demo.id` / `petugas123`

---

## Tiga jenis akun

| Peran | Login dengan | Bisa apa |
|---|---|---|
| **Admin** (guru pendamping) | Email | Semua fitur: setor, **tarik saldo**, ubah harga, **tambah/ubah/hapus pengguna**, rekap |
| **Petugas** (siswa petugas) | Email | Catat setoran, lihat saldo dan rekap. Tidak bisa tarik saldo. |
| **Siswa** | NIS | Hanya melihat saldo dan riwayatnya sendiri, dan mengganti kata sandinya |

Semua orang masuk lewat **satu halaman login** dengan satu kolom **NIS atau email**. Sistem mengenali otomatis: kalau yang diketik berisi `@`, dianggap email admin/petugas; selain itu dianggap NIS siswa. Saat mengetik, muncul penanda "Masuk sebagai Siswa" atau "Masuk sebagai Admin / Petugas".

---

## Langkah 1 — Buat proyek Supabase

1. Buka **supabase.com**, daftar, lalu klik **New project**.
2. Isi nama proyek, misalnya `bank-sampah-sekolah`.
3. Buat **Database Password** yang kuat dan simpan baik-baik.
4. Pilih **Region** terdekat, misalnya **Southeast Asia (Singapore)**.
5. Klik **Create new project** dan tunggu 1–2 menit.

## Langkah 2 — Buat tabel database

1. Buka **SQL Editor** → **New query**.
2. Salin seluruh isi `supabase/schema.sql`, tempel, klik **Run**. Harus muncul *Success*.

> Ingin memastikan aturan saldo di database bekerja? Jalankan `supabase/uji.sql` di SQL Editor. Hasilnya harus *SEMUA UJI LULUS*. Semua data uji dibatalkan otomatis, data asli tidak berubah.

## Langkah 3 — Atur login

1. Buka **Authentication** → **Sign In / Providers** (atau **Settings**). Matikan **Allow new users to sign up**. Semua akun dibuat oleh admin dari aplikasi.
2. Masih di Authentication, buka **Rate Limits**. Naikkan batas **sign-in** (misalnya 150 per 5 menit). Ini penting kalau banyak siswa masuk bersamaan dari wifi sekolah yang sama.

## Langkah 4 — Buat akun admin pertama

1. **Authentication** → **Users** → **Add user** → **Create new user**. Isi email dan kata sandi guru, centang **Auto Confirm User**, lalu simpan.
2. **SQL Editor** → **New query** → salin isi `supabase/admin-pertama.sql`. Ganti email dan nama, lalu **Run**.

Akun lain (admin kedua, petugas, siswa) dibuat langsung dari aplikasi.

## Langkah 5 — Pasang fungsi kelola pengguna

Fungsi ini yang membuat admin bisa menambah, mengubah, dan menghapus akun dari aplikasi dengan aman. Kunci rahasia Supabase tetap di server, tidak pernah ada di HP.

1. Di menu kiri, buka **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Beri nama persis: `kelola-pengguna`
3. Hapus contoh kode, lalu tempel seluruh isi `supabase/functions/kelola-pengguna/index.ts`.
4. Klik **Deploy function** dan tunggu sampai selesai.

Biarkan pengaturan **Verify JWT** tetap menyala (bawaan). Kalau menu di dashboard berbeda, cari opsi untuk membuat Edge Function lewat editor di browser.

## Langkah 6 — Hubungkan aplikasi ke Supabase

1. **Project Settings** → **API** (di versi baru: **API Keys** dan **Data API**). Salin:
   - **Project URL**, contoh `https://abcdxyz.supabase.co`
   - **anon public key** atau **publishable key**
2. Buka `web/config.js` dengan Notepad, isi:

```js
window.APP_CONFIG = {
  NAMA_SEKOLAH: "SMA Muhammadiyah Al-Ghifari",
  NAMA_PROGRAM: "Tabungan Hijau",
  LOKASI: "Batanghari",
  SUPABASE_URL: "https://abcdxyz.supabase.co",
  SUPABASE_ANON_KEY: "tempel-kunci-anon-di-sini",
  DOMAIN_SISWA: "siswa.banksampah.example"
};
```

> **Jangan** memasukkan **service_role key** atau **secret key** ke file ini.
>
> `DOMAIN_SISWA` dibiarkan saja. Siswa login dengan NIS, dan di balik layar NIS diubah menjadi alamat seperti `240001@siswa.banksampah.example`. Alamat ini tidak pernah dikirimi email.

## Langkah 7 — Online-kan di Cloudflare Pages

1. Buka **dash.cloudflare.com**, daftar gratis.
2. **Workers & Pages** → **Create** → tab **Pages** → **Upload assets**.
3. Beri nama proyek, misalnya `bank-sampah-smansa`. Alamatnya menjadi `https://bank-sampah-smansa.pages.dev`.
4. Seret **isi folder `web`** ke kotak unggah, lalu klik **Deploy site**.

Kalau nanti ada perubahan file, unggah ulang lewat **Create new deployment** di proyek yang sama.

## Langkah 8 — Isi data awal

1. Buka alamat aplikasi, ketik email admin dan kata sandi, lalu **Masuk**.
2. **Kelola** → isi **harga per kg** tiap jenis sampah → **Simpan Harga**.
3. **Kelola** → **Kelola pengguna** → **Impor Siswa**. Salin kolom Nama, Kelas, NIS dari Excel, tempel, pilih kata sandi awal (sama dengan NIS, atau satu untuk semua), lalu **Impor dan Buat Akun**. Maksimal 100 siswa per impor.
4. **Tambah Pengguna** → pilih **Petugas** untuk siswa petugas (login pakai email).
5. Bagikan alamat aplikasi ke siswa. Mereka cukup mengetik NIS dan kata sandi awal di halaman login yang sama, lalu sebaiknya langsung mengganti kata sandi.

Untuk memasang di HP: **Android (Chrome)** pilih menu ⋮ → **Tambahkan ke layar utama**. **iPhone (Safari)** pilih Bagikan → **Tambahkan ke Layar Utama**.

---

## Fitur

| Menu | Peran | Fungsi |
|---|---|---|
| **Beranda** | admin, petugas | Total sampah bulan ini, setoran terbaru, tombol cepat |
| **Setor** | admin, petugas | Cari siswa **atau ketuk Pindai untuk memindai kartu QR siswa**, pilih jenis sampah, isi berat. Nilainya langsung masuk ke saldo |
| **Tarik** | admin | Pilih siswa (ketik atau Pindai kartu), isi jumlah (atau tombol cepat / Semua saldo), konfirmasi. **Saldo langsung berkurang** |
| **Saldo** | admin, petugas | Daftar saldo semua siswa, riwayat tiap siswa (dengan nama **petugas yang mencatat**), unduh buku tabungan dan kartu QR siswa |
| **Rekap & laporan** | admin, petugas | Grafik per minggu dan diagram donat jenis sampah (bisa diketuk), kelas paling aktif, **dampak lingkungan**, sorotan, pindah bulan dengan tombol ‹ ›. **Unduh laporan PDF dan Excel** (rincian setoran/penarikan memuat kolom *Dicatat oleh*) |
| **Kelola → Kelola pengguna** | admin | Tambah, ubah (nama, kelas, NIS, email, peran, kata sandi), hapus akun; impor siswa |
| **Kelola → Naik kelas** | admin | Ubah kelas semua siswa sekaligus di awal tahun ajaran |
| **Kelola → Cadangan data** | admin | Cadangan otomatis mingguan, buat cadangan manual, unduh Excel, **pulihkan siswa yang terhapus** |
| **Peringkat** | semua | Papan peringkat siswa dan kelas paling rajin (bulan ini, tahun ini, semua waktu) |
| **Kartu QR** | admin, petugas | Cetak kartu siswa ber-QR (8 kartu per A4), per kelas atau semua |
| **Kelola / Akun** | semua staf | Harga sampah, ganti kata sandi, keluar |
| **Halaman siswa** | siswa | Saldo, total kg, jumlah yang sudah ditarik, **level penabung** (Bibit → Tunas → Pohon Muda → Pohon Rindang → Penjaga Hutan), **dampak lingkungan**, **papan peringkat**, **Kartu saya** (QR untuk menyetor), **unduh buku tabungan PDF**, riwayat, ganti kata sandi |

**Cara kerja tarik saldo:** saldo dihitung dari total setoran dikurangi total penarikan. Setelah admin menekan **Ya, tarik**, penarikan tercatat dan saldo siswa langsung berkurang di semua layar, termasuk di akun siswa itu sendiri. Penarikan yang melebihi saldo otomatis ditolak oleh database.

**Membatalkan setoran yang salah input (khusus admin):** buka **Saldo** → pilih siswa (atau daftar *Setoran terbaru* di Beranda) → ketuk ikon **tempat sampah** pada setoran itu → **Ya, batalkan**. Saldo siswa langsung berkurang. Setoran yang nilainya sudah ditarik tidak bisa dibatalkan, supaya saldo tidak minus.

**Membatalkan penarikan yang salah input (khusus admin):** buka **Tarik** (daftar *Penarikan terakhir*) atau **Saldo** → pilih siswa → ketuk ikon **tempat sampah** pada penarikan itu → **Ya, batalkan**. Saldo siswa bertambah kembali. Kalau uangnya sudah diserahkan, minta dikembalikan dulu.

**Kartu QR siswa:** buka **Kartu QR** di Beranda (atau Kelola) → pilih kelas → **Unduh Kartu (PDF)** → cetak dan gunting. Isi QR hanya NIS siswa (bukan kata sandi). Saat menyetor, petugas membuka **Setor** → **Pindai** → izinkan kamera → arahkan ke kartu; nama siswa langsung terpilih. Siswa yang lupa membawa kartu bisa menunjukkan QR dari menu **Kartu saya** di akunnya. Di HP Android (Chrome) pemindaian paling cepat; di iPhone dan laptop juga bisa, memakai pembaca QR bawaan aplikasi.

**Naik kelas (awal tahun ajaran, khusus admin):** **Kelola → Naik kelas**. Kelas baru sudah diisi otomatis (X-2 → XI-2, XI-2 → XII-2, XII-2 → LULUS *tahun ini*); periksa, ubah atau kosongkan kelas yang tidak berubah, lalu **Simpan Kenaikan Kelas**. Semua kelas diganti sekaligus, dan cadangan data dibuat otomatis lebih dulu. Siswa yang lulus tetap terlihat (kelas *LULUS …*) sampai saldonya ditarik dan akunnya dihapus.

**Struk setoran:** setelah setoran disimpan, ketuk **Struk** untuk melihat buktinya, lalu **WhatsApp** (pilih kontak orang tua atau siswa) atau **Cetak**. Struk setoran lama bisa dibuka dengan mengetuk setoran di Riwayat (halaman siswa, detail saldo, atau Setoran terbaru di Beranda). Siswa juga melihat tanda **Baru** pada setoran yang masuk sejak terakhir mereka membuka aplikasi.

**Jenis sampah:** di **Kelola** → *Jenis & harga sampah*, admin bisa menambah jenis baru (misalnya botol kaca) dan menghilangkan centang **Dipakai** pada jenis yang tidak diterima lagi. Jenis yang tidak dipakai hilang dari menu Setor, tetapi riwayat dan laporannya tetap ada. Jenis tidak bisa dihapus supaya riwayat lama tetap utuh.

**Laporan harian, mingguan, bulanan, tahunan:** di atas halaman **Rekap** pilih *Harian*, *Mingguan* (Senin–Minggu), *Bulanan*, atau *Tahunan*, lalu geser periodenya dengan tombol ‹ › atau ketuk tanggalnya. Ringkasan, grafik, PDF, Excel, dan laporan per kelas mengikuti periode yang dipilih.

**Laporan per kelas (untuk wali kelas):** buka **Rekap**, pilih periode, lalu di kartu *Laporan per kelas* pilih kelas (atau *Semua kelas*: tiap kelas satu halaman) → **Unduh Laporan Kelas (PDF)**. Isinya daftar siswa dengan setoran pada periode itu, total sampah, saldo, daftar siswa yang belum menyetor, dan kolom tanda tangan wali kelas serta penyusun.

**Dampak lingkungan:** perkiraan emisi CO₂ yang dicegah, jumlah botol plastik, dan pohon yang terselamatkan, dihitung dari jenis dan berat sampah (plastik 1,5 kg CO₂/kg dan ±40 botol/kg; kertas & kardus 1 kg CO₂/kg dan ±17 pohon/ton; logam 4 kg CO₂/kg). Tampil di akun siswa, layar Rekap, serta laporan PDF dan Excel. Ini angka perkiraan untuk edukasi, bukan hasil pengukuran.

**Cadangan data:** database membuat cadangan lengkap otomatis **setiap Senin pukul 01.00 WIB** (disimpan 4 terakhir), sebelum naik kelas (3 terakhir), dan saat admin menekan **Buat Cadangan Sekarang** (5 terakhir). Buka **Kelola → Cadangan data** untuk mengunduh cadangan sebagai Excel; simpan sesekali di komputer sekolah atau Google Drive. Setiap kali akun siswa dihapus, datanya juga disalin ke daftar *Siswa yang dihapus* dan bisa dikembalikan dengan **Pulihkan**: siswa, riwayat setoran, penarikan, dan saldonya kembali persis seperti semula. Akun login tidak ikut pulih, jadi buat akun baru dengan NIS yang sama di **Kelola pengguna** (aplikasi otomatis menyambungkannya ke data lama).

**Menghapus akun:**
- Akun **siswa**: akun dan **seluruh datanya ikut terhapus** dari aplikasi (riwayat setoran, penarikan, dan saldo). Laporan bulan-bulan sebelumnya ikut berubah. Kalau siswa masih punya saldo, serahkan dulu uangnya lewat menu **Tarik** sebelum menghapus. Salinan datanya tersimpan di **Kelola → Cadangan data → Siswa yang dihapus** dan bisa dipulihkan bila ternyata salah hapus.
- Akun **admin/petugas**: hanya akunnya yang dihapus; setoran siswa yang pernah dicatatnya tetap tersimpan.
- Admin tidak bisa menghapus atau mengubah peran akunnya sendiri, supaya tidak terkunci dari aplikasi.

**Lupa kata sandi:** admin membuka **Kelola pengguna** → pilih akun → isi **Kata sandi baru** → **Simpan Perubahan**.

## Keamanan yang sudah ada

- Nilai setoran dihitung oleh database, jadi tidak bisa diubah dari HP.
- Harga lama tersimpan di tiap setoran, sehingga mengubah harga tidak mengubah saldo lama.
- Siswa hanya bisa membaca datanya sendiri. Ini dijaga oleh database, bukan hanya oleh tampilan.
- Hanya admin yang bisa menarik saldo dan mengelola akun, juga dijaga oleh database dan fungsi server.
- Kunci rahasia Supabase hanya ada di Edge Function, tidak pernah dikirim ke HP.

## Laporan untuk hibah dan arsip

Buka **Rekap & laporan**, pilih bulan, lalu pilih salah satu tombol unduh. Semua laporan dibuat langsung di HP atau laptop, tanpa perlu internet tambahan.

| Format | Isi | Cocok untuk |
|---|---|---|
| **PDF** | Kop dengan logo sekolah, 4 kartu ringkasan, sorotan periode, grafik batang per minggu, diagram donat jenis sampah, peringkat kelas, 10 penabung teratas, rincian setoran dan penarikan, saldo seluruh siswa, kolom tanda tangan guru pendamping | Lampiran laporan hibah, dicetak, dikirim ke kepala sekolah |
| **Excel (.xlsx)** | 4 lembar berwarna dengan logo sekolah: *Ringkasan* (dengan batang data sebagai diagram di dalam sel), *Setoran*, *Penarikan*, *Saldo Siswa*. Ada filter, judul terkunci saat digulir, baris total otomatis, judul tabel berulang dan nomor halaman saat dicetak | Mengolah data lebih lanjut, membuat grafik sendiri, cadangan data |

Siswa juga bisa mengunduh **buku tabungan PDF** miliknya sendiri. Admin dan petugas bisa mengunduh buku tabungan siswa mana pun dari menu **Saldo** → pilih siswa.

## Kalau ada masalah

| Pesan | Penyebab dan solusi |
|---|---|
| "Fungsi kelola-pengguna belum terpasang" | Langkah 5 belum dilakukan, atau nama fungsinya bukan persis `kelola-pengguna` |
| "Format email tidak valid" saat membuat akun siswa | Ganti `DOMAIN_SISWA` di `config.js` **dan** di baris `DOMAIN_SISWA` di `index.ts` dengan nilai yang sama, misalnya `siswa.namasekolah.sch.id`, lalu deploy ulang keduanya |
| "Terlalu banyak percobaan masuk" | Naikkan batas sign-in (Langkah 3 poin 2) |
| "Belum terdaftar" setelah login | Akun ada di Authentication, tetapi belum dijalankan `admin-pertama.sql` atau belum dibuat lewat menu Pengguna |
| Aplikasi tidak bisa dibuka setelah libur panjang | Proyek Supabase gratis bisa dijeda kalau lama tidak dipakai. Ping otomatis di `.github/workflows/jaga-supabase.yml` mencegahnya (Senin & Kamis). Kalau tetap terjeda: buka dashboard Supabase, klik **Restore project** (data tidak hilang), lalu cek tab **Actions** di GitHub — aktifkan lagi workflow-nya bila dimatikan GitHub |

Batas paket gratis Supabase dan Cloudflare bisa berubah. Cek halaman harga masing-masing sebelum dipakai. Untuk satu sekolah, kapasitasnya umumnya lebih dari cukup. Unduh laporan Excel setiap akhir bulan sebagai cadangan.

## Struktur file

```
bank-sampah-digital/
├── PANDUAN.md
├── supabase/
│   ├── schema.sql                   jalankan sekali (Langkah 2)
│   ├── admin-pertama.sql            jadikan akun pertama admin (Langkah 4)
│   ├── uji.sql                      uji aturan saldo (aman, tidak mengubah data)
│   └── functions/kelola-pengguna/
│       └── index.ts                 tempel di Edge Functions (Langkah 5)
└── web/                             unggah isi folder ini ke Cloudflare (Langkah 7)
    ├── index.html
    ├── config.js                    ← isi URL dan kunci Supabase
    ├── app.js                       tampilan dan alur aplikasi
    ├── data.js                      penghubung ke Supabase (dan mode demo)
    ├── laporan.js, huruf.js         pembuat laporan PDF dan Excel
    ├── styles.css
    ├── manifest.webmanifest, sw.js  agar bisa dipasang di HP
    ├── vendor/                      pembuat QR (qrcode-generator, MIT), pembaca QR (jsQR, Apache-2.0), supabase-js 2.45.4 (MIT)
    └── icons/
```
