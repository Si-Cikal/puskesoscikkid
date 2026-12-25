E PUSKESOS Cikulak Kidul - paket siap online
=============================================
Isi folder:
  public/      -> semua berkas aplikasi (index.html, sw.js, manifest, ikon, _headers)
  opsional-berbayar-functions/ -> TIDAK dipakai (WhatsApp otomatis, perlu paket Blaze berbayar)
  firestore.rules, firebase.json

A. FIREBASE HOSTING
  1. npm i -g firebase-tools  ->  firebase login  ->  firebase init (pilih proyek, jangan timpa berkas)
  2. firebase deploy --only hosting,firestore
  3. Aplikasi ini berjalan penuh di paket gratis Spark. Tidak perlu Cloud Functions.

B. GITHUB PAGES
  1. Unggah ISI folder public/ ke repository (index.html harus di akar repository)
  2. Settings -> Pages -> Deploy from a branch -> main / root

C. CLOUDFLARE PAGES
  1. Workers & Pages -> Create -> Pages -> Upload assets (atau hubungkan GitHub)
  2. Unggah ISI folder public/ (output directory: public bila lewat GitHub, tanpa build command)

PENTING
  - Semua berkas di public/ harus berada di folder yang sama.
  - Alamat harus https:// agar tombol "Pasang aplikasi" muncul di HP.
  - Setelah mengganti index.html, naikkan angka puskesos-v3 di sw.js (v3, v4, ...).
  - Jika pindah dari Firebase Auth ke mode uji coba atau sebaliknya, cek pengaturan di bagian atas index.html.

  - ATURAN FIRESTORE: mengunggah public/ ke Cloudflare TIDAK memperbarui aturan database. Setiap firestore.rules berubah, buka Firebase Console -> Firestore Database -> Rules, tempel isi firestore.rules, lalu klik Publish. Jika lupa, simpan kontak darurat, jadwal, dan pengaturan akan ditolak (permission-denied).

JADWAL PETUGAS PELAYANAN BPJS (versi 1.6)
  - Menu admin: "Jadwal petugas BPJS". Isi nama petugas (satu per baris) dan tanggal mulai
    (harus hari layanan, default Selasa), lalu tekan "Buat jadwal otomatis". Sistem membuat
    jadwal 52 minggu, setiap minggu 2 petugas, dan setiap pasangan bergiliran merata.
  - Pertukaran jaga: ubah dropdown pada minggu tertentu, lalu tekan "Simpan perubahan".
  - Nama petugas yang sedang bertugas tampil di beranda, halaman antrian, dan layar TV.
  - Jadwal disimpan di publik/status (field petugasBpjs). Aturan Firestore TIDAK berubah,
    jadi tidak perlu menempel ulang firestore.rules untuk fitur ini.
  - Setelah mengganti index.html, sw.js sudah dinaikkan ke puskesos-v20.

PERUBAHAN LAIN (versi 1.6)
  - Pendaftaran antrian default dibatasi sesuai hari dan jam layanan (Selasa 08.00-12.00).
    Untuk membuka pendaftaran kapan saja, hilangkan centang "Batasi pendaftaran sesuai hari
    dan jam layanan" di Pengaturan antrian, lalu simpan.
  - Teks jadwal di sidebar kini mengikuti pengaturan jadwal (sebelumnya tertulis tetap).
  - Nomor versi di semua halaman diseragamkan menjadi v1.6.
  - Skrip firebase-functions yang tidak dipakai dihapus dari halaman.

TAMPILAN BARU BERANDA WARGA + PENGINGAT JADWAL BPJS (versi 1.7)
  Berkas baru/berubah: public/index.html, public/sw.js (puskesos-v21), firestore.rules,
  pengingat-bpjs/kirim.js, pengingat-bpjs/package.json, .github/workflows/pengingat-bpjs.yml

  Pengingat dikirim lewat Firebase Cloud Messaging (paket gratis Spark, tidak perlu Blaze):
    Senin 17.00 WIB  -> "Besok pelayanan BPJS" (untuk hari Selasa)
    Selasa 07.00 WIB -> "Hari ini pelayanan BPJS"
  Notifikasi tetap muncul walau aplikasi ditutup, asalkan warga sudah mengaktifkannya.

  LANGKAH PENGATURAN (sekali saja)
  1. Firebase Console -> Project settings -> Cloud Messaging -> Web Push certificates
     -> Generate key pair. Salin kunci tersebut ke index.html: ganti ISI_VAPID_KEY.
  2. Firebase Console -> Project settings -> Service accounts -> Generate new private key.
     Simpan berkas JSON-nya sebagai rahasia GitHub bernama FIREBASE_SERVICE_ACCOUNT.
  3. Di GitHub: Settings -> Variables -> tambahkan APP_URL berisi alamat https aplikasi.
  4. Letakkan folder .github/ dan pengingat-bpjs/ di akar repository GitHub yang dipakai
     untuk workflow (bukan di dalam public/). Lalu jalankan manual sekali lewat tab Actions
     untuk memastikan berhasil.
  5. Firebase Console -> Firestore -> Rules: tempel isi firestore.rules, lalu Publish.
     Tanpa ini, tombol "Aktifkan pengingat" ditolak (permission-denied).
  6. Unggah public/ seperti biasa.

  CATATAN
  - Warga harus memasang aplikasi ke layar utama HP agar pengingat berfungsi di iPhone
    (iOS 16.4 ke atas). Di Android, cukup Chrome dan izin notifikasi.
  - Jadwal GitHub Actions bisa terlambat beberapa menit dari jadwal.
  - Pengingat hanya dikirim jika ada petugas terjadwal untuk hari Selasa tersebut.

VERSI 1.8 (tampilan warga dan jadwal 2027)
  - Jadwal petugas BPJS dimulai Selasa 5 Januari 2027 (default). Jika jadwal sudah pernah
    disimpan di menu admin, buka "Jadwal petugas BPJS", isi tanggal mulai 05-01-2027, lalu
    tekan "Buat jadwal otomatis".
  - Halaman warga dirombak: satu sistem warna krem-oranye-gelap, tata letak responsif
    (HP: satu kolom; tablet: dua kolom; desktop: kartu lebar), dan navigasi bawah untuk HP.
  - Service worker: puskesos-v22.

VERSI 1.9 (palet warna)
  - Warna resmi: hijau laut (#14A38A / #0E8C78), navy (#0B2A4A), merah (#D7263D),
    oranye (#F7941D), dan putih. Diterapkan di seluruh halaman warga.
  - Service worker: puskesos-v23.
