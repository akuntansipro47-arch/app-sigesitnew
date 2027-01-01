/**
 * Catatan perubahan (changelog) yang ditampilkan sebagai POP UP ke pengguna.
 *
 * CARA PAKAI — TAMBAHKAN ENTRI DI SINI SETIAP ADA PERUBAHAN/PERBAIKAN:
 *   1. Sisipkan objek baru di POSISI PALING ATAS (urut terbaru → terlama).
 *   2. `id` unik dan stabil (jangan pernah diubah lagi), `date` format YYYY-MM-DD.
 *   3. `title` singkat, `items` maksimal 4-5 butir, bahasa Indonesia sederhana.
 *   4. Build + deploy — pengguna yang membuka aplikasi akan melihat pop up
 *      "Pembaruan Sistem" berisi entri yang belum pernah mereka lihat.
 *
 * Penanda "sudah dilihat" disimpan per perangkat di localStorage
 * (`sigesit.changelog.seen`) dan hanya ditandai saat user menekan "Mengerti".
 */

export type ChangelogEntry = {
  /** Unik & stabil — dipakai sebagai penanda "sudah dilihat". */
  id: string
  /** Tanggal rilis, format YYYY-MM-DD. */
  date: string
  title: string
  items: string[]
}

/** Urut: terbaru di atas. */
export const CHANGELOG: ChangelogEntry[] = [
  {
    id: '2027-01-01-posbindu-import-nik-opsional',
    date: '2027-01-01',
    title: 'CKG & POSBINDU: NIK pada import Excel menjadi opsional / disarankan',
    items: [
      'Kolom NIK pada import CKG & POSBINDU tidak lagi wajib — header NIK boleh tidak disertakan dan sel NIK boleh dikosongkan.',
      'Bila NIK diisi, nilainya tetap harus 16 digit angka. Baris tanpa NIK tetap bisa diimpor dan peserta baru dibuat berdasarkan nama, tanggal lahir, dan posyandu.',
      'Form pemeriksaan CKG & POSBINDU juga mengizinkan NIK kosong (opsional / disarankan), dan template Panduan diperbarui.',
    ],
  },
  {
    id: '2026-12-28-logout-otomatis-7-menit-idle',
    date: '2026-12-28',
    title: 'Logout otomatis diperpanjang menjadi 7 menit tanpa aktivitas',
    items: [
      'Batas waktu logout otomatis diubah dari 3 menit menjadi 7 menit sejak aktivitas terakhir pengguna.',
      'Pemberitahuan di halaman login setelah logout otomatis ikut menyesuaikan menjadi 7 menit.',
    ],
  },
  {
    id: '2026-12-27-notifikasi-versi-baru-tab-lama',
    date: '2026-12-27',
    title: 'Pemberitahuan versi baru untuk tab yang sudah lama terbuka',
    items: [
      'Aplikasi kini mengecek versi build terbaru di server saat tab kembali aktif, saat jendela difokuskan, dan setiap 60 detik.',
      'Bila server memiliki versi lebih baru, muncul banner di kanan bawah dengan tombol "Muat Ulang Sekarang" sehingga tab tidak lagi tertahan di kode lama/cache PWA.',
      'Setelah pembaruan ini, tab yang masih menjalankan versi lama perlu dimuat ulang sekali secara manual (F5 / muat ulang) agar banner versi baru ikut aktif.',
    ],
  },
  {
    id: '2026-12-27-import-ckg-header-opsional',
    date: '2026-12-27',
    title: 'Import Excel CKG & POSBINDU dan CKG & POSYANDU: kolom opsional tidak wajib disertakan',
    items: [
      'File import tidak lagi harus memuat semua header/kolom — hanya kolom bertanda "Wajib" yang harus ada: Tanggal, Kelurahan, Nama Posyandu, Nama Lengkap/Anak, dan NIK.',
      'Semua kolom bertanda "Opsional" boleh dihapus atau tidak disertakan; nilainya otomatis dianggap kosong saat import.',
      'Urutan kolom bebas dan nama header tetap harus sama dengan template. Kolom yang tidak dikenal tetap ditolak.',
      'Sheet Panduan pada template diperbarui dengan penjelasan aturan kolom opsional ini.',
    ],
  },
  {
    id: '2026-12-27-logout-otomatis-3-menit-idle',
    date: '2026-12-27',
    title: 'Keamanan: Logout otomatis jika tidak ada aktivitas selama 3 menit',
    items: [
      'Aplikasi kini otomatis keluar (logout) jika tidak digunakan selama 3 menit — tidak ada gerakan mouse, ketikan, sentuhan, gulir, atau klik.',
      'Aktivitas di salah satu tab ikut dihitung, sehingga tetap masuk selama masih ada yang menggunakan aplikasi.',
      'Setelah logout otomatis, halaman login menampilkan pemberitahuan untuk masuk kembali.',
      'Tombol "Keluar" manual tetap berfungsi seperti biasa.',
    ],
  },
  {
    id: '2026-12-27-ckg-posbindu-ptm-multi-hipertensi',
    date: '2026-12-27',
    title: 'CKG & POSBINDU: Riwayat PTM bisa pilih lebih dari satu + opsi Hipertensi',
    items: [
      'Bagian "Riwayat PTM Pada Keluarga" dan "Riwayat PTM Diri Sendiri" kini memakai kotak centang (checkbox) — bisa pilih lebih dari satu, tidak lagi hanya satu pilihan.',
      'Tambahan opsi baru: "Hipertensi" (opsi kini: Benjolan Abnormal Pada Payudara, Kolesterol Tinggi, Hipertensi, Asma, Diabetes, Kanker, Jantung, Stroke).',
      'Export Excel, detail data, pencarian, dan export Pemetaan Data menampilkan semua pilihan PTM dipisah koma.',
      'Import Excel & template Panduan diperbarui: kolom Riwayat PTM keluarga/diri boleh berisi lebih dari satu opsi dipisah koma atau titik koma (mis. "Diabetes; Hipertensi").',
      'Data lama tetap aman: pilihan PTM yang sudah tersimpan otomatis terbaca di form dan detail tanpa perubahan.',
    ],
  },
  {
    id: '2026-12-26-entry-fasilitas-jamban-praktik-sumber-air-multi',
    date: '2026-12-26',
    title: 'Entry Data: Fasilitas Jamban & praktik Sumber Air bisa pilih lebih dari satu',
    items: [
      'Bagian Fasilitas Jamban (Buang Air Besar di Jamban, Jamban Milik Sendiri, Kloset Leher Angsa) kembali memakai kotak centang (checkbox) — bisa pilih lebih dari satu, keterangan "(pilih salah satu)" dihapus.',
      'Bagian Sumber Air dipisah menjadi dua kelompok: "Jenis Sumber Air" (8 opsi Layak/Tidak Layak) tetap pilihan tunggal (radio), sedangkan "Praktik Pengolahan & Penyimpanan" (Air diolah/Dimasak, Air baku keruh diendapkan/disaring, Air disimpan tertutup, Makanan tertutup, Pisah dari B3, Terapkan 5 kunci Pangan) kembali kotak centang — bisa pilih lebih dari satu.',
      'Import Excel & template mengikuti aturan baru: praktik Sumber Air dan Fasilitas Jamban boleh banyak Ya; batas 1 Ya hanya berlaku untuk jenis sumber air dan pilar Jamban.',
      'Data lama tidak diubah — perubahan aturan ini berlaku saat entry dibuka dan disimpan ulang.',
    ],
  },
  {
    id: '2026-12-26-entry-filter-tanggal-default-kosong',
    date: '2026-12-26',
    title: 'Entry Data: filter tanggal default kini tanpa batas',
    items: [
      'Perbaikan atas laporan "filter Kelurahan + RW hanya menampilkan 2 baris padahal pencarian menampilkan 495": penyebabnya bukan filter RW, melainkan rentang tanggal default (tgl 1 bulan berjalan s.d. hari ini) yang menyaring keluar entry ber-tanggal masa depan.',
      'Banyak entry ber-tanggal setelah hari ini (mis. 31/12/2026 hasil impor bulk, atau 02/01/2027) — total 1.310 entry di seluruh data. Entry itu kini tetap tampil sejak awal karena Tanggal Awal & Tanggal Akhir default kini kosong (tanpa batas).',
      'Rentang tanggal tetap berfungsi: isi Tanggal Awal/Akhir untuk menyaring, dan tombol "Reset Filter" juga mengosongkannya kembali.',
      'Pencarian bebas tetap mengabaikan rentang tanggal seperti sebelumnya.',
    ],
  },
  {
    id: '2026-12-26-entry-sumber-air-satu-pilihan',
    date: '2026-12-26',
    title: 'Entry Data: Sumber Air menjadi satu pilihan',
    items: [
      'Bagian Sumber Air pada form Entry Data kini pilihan tunggal (radio) — hanya satu dari 14 pilihan ("Layak : Perpipaan" s.d. "Terapkan 5 kunci Pangan") yang dapat dipilih, dengan keterangan "(pilih salah satu)".',
      'Memilih opsi lain otomatis melepas opsi sebelumnya. Pada entry lama yang dulu tercentang beberapa opsi, hanya satu yang tampil terpilih dan sisanya tersimpan sebagai Tidak saat entry tersebut disimpan ulang.',
      'Pilihan jawaban lama pada data Entry Data yang belum diedit tidak diubah.',
      'Import Excel: bila satu baris mengisi lebih dari 1 Ya pada pilar Sumber Air, hanya Ya pertama yang dipakai dan sisanya menjadi Tidak (ada peringatan); sheet Panduan template menjelaskan aturan pilihan tunggal ini.',
      'Pilar CTPS tetap multi pilihan karena sembilan praktiknya dinilai independen.',
    ],
  },
  {
    id: '2026-12-26-entry-fasilitas-jamban-satu-pilihan',
    date: '2026-12-26',
    title: 'Entry Data: Fasilitas Jamban menjadi satu pilihan',
    items: [
      'Bagian Fasilitas Jamban pada form Entry Data kini pilihan tunggal (radio) — hanya satu dari "Buang Air Besar di Jamban", "Jamban Milik Sendiri", atau "Kloset Leher Angsa" yang dapat dipilih, dengan keterangan "(pilih salah satu)".',
      'Memilih opsi lain otomatis melepas opsi sebelumnya, termasuk pada entry lama yang sebelumnya tercentang lebih dari satu (tersimpan sebagai Tidak saat entry tersebut disimpan ulang).',
      'Pilihan jawaban lama pada data Entry Data yang belum diedit tidak diubah.',
      'Import Excel: bila satu baris mengisi lebih dari 1 Ya pada pilar Fasilitas Jamban, hanya Ya pertama yang dipakai dan sisanya menjadi Tidak (ada peringatan).',
      'Sheet Panduan template import menjelaskan aturan pilihan tunggal untuk pilar Fasilitas Jamban.',
    ],
  },
  {
    id: '2026-12-26-ckg-posyandu-format-panah-angka',
    date: '2026-12-26',
    title: 'CKG & POSYANDU: format tombol, navigasi panah, jawaban 1/2',
    items: [
      'Susunan tombol header CKG & POSYANDU disamakan dengan CKG & POSBINDU: Export Excel, Download Template, Import Excel sebaris, lalu tombol + Kunjungan Baru di baris bawah rata kanan.',
      'Navigasi form memakai tombol panah keyboard: panah kanan/bawah pindah ke field atau tombol berikutnya, panah kiri/kembali ke sebelumnya (Tab tetap berfungsi; pada select panah atas/bawah tetap memilih opsi, pada teks panah berpindah hanya saat kursor sudah di ujung, pada tanggal panah tetap seperti bawaan browser).',
      'Jawaban Ya/Tidak pada blok Pengukuran Pertumbuhan (Kelas Ibu Balita, Punya BPJS, Air Bersih, Jamban Sehat, Imunisasi, Ada yang Merokok, Riwayat Kecacingan, Riwayat Ibu KEK, Penyakit Penyerta) kini berupa angka: 1 = Ya, 2 = Tidak.',
      'Data lama "Ya"/"Tidak" otomatis dikonversi menjadi 1/2; template import, sheet Contoh, dan Panduan memakai pilihan 1/2 (file lama berisi Ya/Tidak tetap diterima).',
      'Detail data, export Excel, dan tampilan Pemetaan Data ikut menampilkan angka 1/2.',
    ],
  },
  {
    id: '2026-12-26-ckg-posbindu-no-kk',
    date: '2026-12-26',
    title: 'CKG & POSBINDU: field No. KK pada peserta',
    items: [
      'Form pemeriksaan CKG & POSBINDU: tambah field "No. KK" tepat setelah Nama Lengkap (opsional, maksimal 16 digit angka) dan tersimpan pada data peserta.',
      'Daftar pemeriksaan: kolom "No. KK" tampil setelah "Nama Peserta"; pencarian bebas ikut mencari No. KK.',
      'Detail data (view only): baris "No. KK" tampil setelah Nama Lengkap.',
      'Export Excel: kolom "No. KK" ditambahkan setelah kolom Nama.',
      'Import massal: template dan proses impor mendukung kolom "No. KK" (opsional, validasi 16 digit) — data peserta lama hanya ditimpa bila kolom terisi.',
      'Pemetaan Data: peserta CKG & POSBINDU kini ikut terhubung ke keluarga lewat No. KK (metode keterkaitan "Entry ↔ CKG & POSBINDU: No. KK sama" dan "CKG & POSBINDU ↔ CKG & POSYANDU: No. KK sama"), tampil di detail keluarga/NIK serta pada sheet "Detail CKG POSBINDU".',
    ],
  },
  {
    id: '2026-12-25-pemetaan-data-kk-nik',
    date: '2026-12-25',
    title: 'Modul baru: Pemetaan Data KK & NIK lintas modul',
    items: [
      'Modul "Pemetaan Data" (menu 🔗 Pemetaan Data, akses modul terpisah di Pengguna) menghubungkan data Entry Data, CKG & POSBINDU, dan CKG & POSYANDU berdasarkan No. Kartu Keluarga (KK) dan NIK — baca saja, tidak mengubah data modul asal.',
      'Tab Ringkasan: statistik kelompok KK-NIK, KK/NIK unik, kelompok lintas modul, keterkaitan 3 modul, komposisi keterkaitan, dan cakupan data.',
      'Tab Pemetaan KK: daftar kelompok keluarga dengan filter kelurahan, status keterkaitan, dan pencarian bebas; tombol Detail menampilkan seluruh data terkait (Entry Data termasuk jawaban kuesioner on-demand, CKG & POSBINDU peserta + pemeriksaan, CKG & POSYANDU orang tua + anak + kunjungan) beserta temuan.',
      'Tab Pemetaan NIK: daftar unik NIK dengan peran di tiap modul (kepala keluarga Entry, peserta CKG & POSBINDU, orang tua/anak CKG & POSYANDU), filter modul/peran, dan detail per NIK.',
      'Tab Temuan & Anomali: deteksi nama berbeda untuk NIK sama, NIK di beberapa KK, NIK/KK tidak 16 digit, NIK kepala/orang tua tidak cocok, KK tanpa NIK, orang tua tanpa KK, anak tanpa orang tua/kunjungan, NIK di beberapa peran/modul, dan wilayah berbeda antar modul.',
      'Export Excel mengikuti filter tab aktif dengan 6 sheet: Pemetaan KK, Pemetaan NIK, Detail Entry Data, Detail CKG & POSBINDU, Detail CKG & POSYANDU, dan Temuan.',
      'Akses modul diberikan terpisah melalui Pengguna (Super Admin otomatis); Kader tidak mendapat akses modul ini.',
    ],
  },
  {
    id: '2026-12-25-ckg-posyandu-anak-sama-dengan-posbindu',
    date: '2026-12-25',
    title: 'Modul CKG & POSYANDU (anak) disamakan dengan CKG & POSBINDU',
    items: [
      'Struktur tab disamakan: Dashboard · Daftar Kunjungan · Master Posyandu (akses terpisah Master Posyandu), lalu Data Anak/Sasaran, Monitoring Posyandu, dan Laporan & Rekapitulasi.',
      'Tombol header mengikuti pola CKG & POSBINDU: Export Excel (mengikuti filter daftar, detail lengkap), Download Template, Import Excel massal (validasi sebelum simpan), dan + Kunjungan Baru.',
      'Daftar Kunjungan kini punya filter Tanggal Awal–Akhir, Wilayah/Kelurahan, RW, RT, Nama Posyandu, pencarian bebas (mengabaikan rentang tanggal), pagination 1.000 baris, pilih baris untuk Duplicate dan Hapus Terpilih (khusus Super Admin, konfirmasi ketik HAPUS).',
      'Detail per kunjungan (view only) menampilkan seluruh isi 7 seksi; Master Posyandu memakai master yang sama (tambah/ubah/hapus, pencarian bebas, filter wilayah, pencarian kader).',
      'Export di Monitoring & Laporan kini mengikuti filter Dashboard (periode & wilayah).',
    ],
  },
  {
    id: '2026-12-25-label-ckg-posbindu',
    date: '2026-12-25',
    title: 'Label modul menjadi CKG & POSBINDU',
    items: [
      'Nama tampilan modul "CKG dan POSBINDU" diganti menjadi "CKG & POSBINDU" (menu, judul halaman, daftar modul di Pengguna, dan tagline Over View).',
      'Fungsi, data, dan akses tidak berubah — hanya penamaan tampilannya.',
    ],
  },
  {
    id: '2026-12-25-export-sesuai-filter-tanggal',
    date: '2026-12-25',
    title: 'Export Excel mengikuti filter tanggal (dan memuat detail lengkap)',
    items: [
      'Koreksi atas perubahan sebelumnya: export di semua modul kini kembali MENARIK DATA BERDASARKAN FILTER TANGGAL yang aktif di daftar (termasuk filter wilayah/pencarian) — sama seperti yang terlihat di tabel.',
      'Entry Data: sheet pertama kini "Detail KK & Jawaban" (seluruh jawaban kuesioner per KK, sesuai filter), sheet kedua ringkasan per entry.',
      'Untuk mengekspor semua data sekaligus, kosongkan/longgarkan rentang tanggal pada filter daftar sebelum menekan Export Excel.',
    ],
  },
  {
    id: '2026-12-25-dashboard-ckg-posbindu',
    date: '2026-12-25',
    title: 'Dashboard baru di CKG & POSBINDU',
    items: [
      'Sub-tab "Dashboard" kini menjadi tampilan awal modul CKG & POSBINDU, sama seperti di CKG & POSYANDU (anak) — dengan filter periode, kelurahan, RW, RT, posyandu, dan kader.',
      'Kartu statistik: total pemeriksaan, peserta terperiksa, sasaran baru/lama, posyandu aktif, dan lansia (≥ 60 tahun).',
      'Insight kelengkapan data & temuan pemeriksaan (sistolik/gula tinggi, perokok, risiko pola hidup, kacamata, pendengaran, lansia dirujuk) serta tren kunjungan per bulan.',
      'Untuk kader, dashboard mengikuti cakupan mapping posyandunya seperti daftar pemeriksaan.',
    ],
  },
  {
    id: '2026-12-25-export-detail-lengkap',
    date: '2026-12-25',
    title: 'Export Excel kini memuat seluruh data detail',
    items: [
      'Entry Data: file export kini berisi 2 sheet — ringkasan per entry (format lama) dan "Detail KK & Jawaban" (satu baris per KK beserta seluruh jawaban kuesioner Ya/Tidak).',
      'CKG & POSBINDU (dewasa): kolom detail yang sebelumnya tidak ikut (jenis gula darah, KB, rokok, penyakit, aktivitas, olahraga, gigi) kini lengkap di file export.',
      'CKG & POSYANDU (anak): tombol baru "Export Detail Excel" mengekspor satu baris per kunjungan dengan seluruh data anak, orang tua, pengukuran, dan skrining.',
    ],
  },
  {
    id: '2026-12-24-overview-dashboard-anak',
    date: '2026-12-24',
    title: 'Beranda kini Over View + ringkasan CKG & POSYANDU (anak)',
    items: [
      'Nama menu "Beranda" diganti menjadi "Over View".',
      'Dashboard CKG & POSYANDU (anak) kini juga tampil di Over View: kartu statistik anak/kunjungan/posyandu aktif dan insight sasaran baru-lama, anak diukur, anak skrining, serta temuan karies/TB.',
      'Kunjungan anak ikut masuk grafik tren bulanan dan sebaran per kelurahan di Over View.',
      'Dashboard anak di modul CKG & POSYANDU tetap ada dengan filter periode/kelurahan/RW/RT/posyandu/kader yang lebih rinci.',
    ],
  },
  {
    id: '2026-12-24-export-semua-data',
    date: '2026-12-24',
    title: 'Export Excel kini menarik SEMUA data',
    items: [
      'Diperbaiki: Export Excel di Entry Data tidak lagi mengikuti filter daftar (yang defaultnya bulan berjalan) — semua data entry kini ikut terekspor.',
      'Perbaikan yang sama diterapkan di Lokasi, Uji Air, Uji Udara, Hasil Pangan/Makanan, CKG & POSBINDU, serta Laporan Jentik (ABJ) dan Laporan DBD: export selalu menarik seluruh data dalam cakupan akses pengguna.',
      'Filter daftar tetap berfungsi seperti biasa untuk tampilan tabel; hanya export yang kini selalu lengkap.',
    ],
  },
  {
    id: '2026-12-24-ckg-identitas-layout-rapi',
    date: '2026-12-24',
    title: 'Tata letak Identitas Anak lebih rapi',
    items: [
      'Seksi 1 form CKG & POSYANDU (anak) ditata ulang per baris penuh: identitas & lokasi, tanggal lahir & umur, KIA, data orang tua, dan alamat — tidak ada lagi kolom berhimpitan/terpotong di layar.',
      'Di tablet menjadi 2 kolom dan di HP 1 kolom seperti form lainnya.',
    ],
  },
  {
    id: '2026-12-24-modul-ckg-posyandu-anak',
    date: '2026-12-24',
    title: 'Modul baru CKG & POSYANDU (anak)',
    items: [
      'Menu baru "CKG & POSYANDU" untuk pendataan anak: Dashboard, Entry Data, Data Anak/Sasaran, Riwayat Pengukuran, Riwayat Skrining, Monitoring Posyandu, dan Laporan & Rekapitulasi.',
      'Form kunjungan anak 7 bagian (identitas, pengukuran, risiko gula, telinga & mata, gigi, TB, review) dengan pencarian anak, auto-umur, Simpan Draft & Submit Final, indikator kelengkapan, dan pencegahan duplikat NIK.',
      'Kader tetap terikat mapping posyandu/wilayahnya; admin & super admin terikat akses modul. Setiap perubahan tercatat di audit log.',
      'Laporan dapat diexport Excel dan dicetak/di-simpan sebagai PDF.',
    ],
  },
  {
    id: '2026-12-24-dashboard-ckg-posbindu',
    date: '2026-12-24',
    title: 'Dashboard diperbarui dengan informasi CKG & POSBINDU',
    items: [
      'Kartu statistik baru "Pemeriksaan CKG & POSBINDU": jumlah pemeriksaan tahun berjalan, peserta, dan posyandu aktif (klik untuk membuka modul).',
      'Insight baru "CKG & POSBINDU": pasien baru/lama, lansia ≥60 tahun, sistolik/gula tinggi, lansia dirujuk, dan rata-rata berat badan.',
      'Pemeriksaan CKG/POSBINDU ikut masuk grafik tren bulanan dan sebaran per kelurahan; tagline dashboard menyebut CKG & POSBINDU.',
      'Untuk kader, angka dashboard dibatasi ke posyandu miliknya (mengikuti data yang bisa ia lihat).',
    ],
  },
  {
    id: '2026-12-23-ckg-import-massal',
    date: '2026-12-23',
    title: 'Import data massal di CKG & POSBINDU',
    items: [
      'Tombol "Download Template" menyediakan template Excel (sheet Data, Contoh, Panduan) yang mencakup SEMUA seksi form: identitas, pemeriksaan kesehatan, perkawinan, merokok, riwayat penyakit & PTM, aktivitas fisik, jalan kaki, olahraga, gigi, pola hidup, penglihatan/pendengaran/edukasi, dan pemeriksaan lansia (79 kolom).',
      'Tombol "Import Excel" membaca .xlsx/.xls/.csv: kesalahan per baris ditampilkan dulu sebelum ada data tersimpan, lalu konfirmasi simpan massal dengan progres.',
      'NIK baru otomatis membuat peserta baru; NIK yang sudah ada memakai data peserta lama. Kader tetap terkunci pada wilayahnya, sama seperti form manual.',
    ],
  },
  {
    id: '2026-12-23-master-posyandu-akses-terpisah',
    date: '2026-12-23',
    title: 'Akses Master Posyandu kini terpisah (modul Pengguna)',
    items: [
      'Di modul Pengguna muncul akses baru "Master Posyandu", terpisah dari "CKG & POSBINDU": admin yang hanya diberi CKG & POSBINDU dapat memakai modul pemeriksaan tetapi TIDAK dapat membuka Master Posyandu.',
      'Centang "Master Posyandu" otomatis menyalakan modul CKG & POSBINDU (karena master adalah bagian modul tersebut).',
      'Super Admin selalu bisa; Kader tetap tidak dapat mengakses Master Posyandu.',
      'Kebijakan database (RLS) ikut diperketat — hanya pemegang akses Master Posyandu yang boleh menambah/mengubah/menghapus daftar posyandu.',
    ],
  },
  {
    id: '2026-12-23-ckg-kader-lihat-data-posyandu-mapping',
    date: '2026-12-23',
    title: 'Kader melihat data posyandu miliknya (termasuk input admin)',
    items: [
      'Kader kini melihat data pemeriksaan pada posyandu yang dipetakan ke dirinya di Master Posyandu — termasuk data yang diinput Super Admin/Admin untuk kader tersebut (sebelumnya hanya data yang ia input sendiri).',
      'Data kader lain tetap tidak terlihat: kader hanya melihat data miliknya sendiri dan data pada posyandu miliknya.',
      'Kader dapat mengubah/menghapus data pada posyandu miliknya (mengikuti pola Entry Data).',
    ],
  },
  {
    id: '2026-12-23-master-posyandu-akses-terbatas',
    date: '2026-12-23',
    title: 'Akses Master Posyandu dibatasi',
    items: [
      'Level Kader tidak lagi dapat mengakses sub-tab Master Posyandu — kader hanya melihat Daftar Pemeriksaan.',
      'Level Admin hanya dapat membuka Master Posyandu bila diberi akses modul CKG & POSBINDU oleh Super Admin; tanpa akses tersebut modul tidak dapat dibuka.',
      'Perbaikan: saat level akses pengguna diganti (mis. Kader → Admin), daftar modul diatur ulang ke default level — modul lama tidak lagi ikut terbawa sehingga admin tidak kebagian akses yang tidak diberikan.',
      'Super Admin tetap dapat mengakses dan mengelola Master Posyandu.',
    ],
  },
  {
    id: '2026-12-23-master-posyandu-edit-langsung',
    date: '2026-12-23',
    title: 'Edit Master Posyandu langsung ke form',
    items: [
      'Saat tombol Edit (atau + Tambah Posyandu) diklik, halaman otomatis melompat ke form edit — tidak perlu scroll manual lagi.',
      'Kolom isian pertama otomatis mendapat fokus siap diketik.',
    ],
  },
  {
    id: '2026-12-23-posyandu-tombol-daftar-saja',
    date: '2026-12-23',
    title: 'Tombol + Pemeriksaan Baru hanya di tab Daftar',
    items: [
      'Tombol "+ Pemeriksaan Baru" tidak lagi muncul di tab Master Posyandu — hanya ada di tab Daftar Pemeriksaan.',
    ],
  },
  {
    id: '2026-12-23-master-posyandu-kader-ketik-cari',
    date: '2026-12-23',
    title: 'Nama Kader di Master Posyandu bisa diketik & dicari',
    items: [
      'Kolom Nama Kader pada form Master Posyandu kini berformat ketik–cari–pilih: ketik nama atau username kader, saran otomatis muncul, lalu pilih.',
      'Bila teks diketik tidak cocok dengan kader mana pun, pemetaan otomatis dikosongkan agar tidak salah sambung.',
    ],
  },
  {
    id: '2026-12-23-master-posyandu-nama-kader',
    date: '2026-12-23',
    title: 'Master Posyandu: kolom RW/RT diganti Nama Kader',
    items: [
      'Kolom RW dan RT pada Master Posyandu dihilangkan; sebagai gantinya ada kolom Nama Kader.',
      'Setiap posyandu kini dipetakan ke kader penanggung jawabnya (form master: pilih Nama Kader).',
      'Untuk kader, dropdown Nama Posyandu otomatis hanya menampilkan posyandu yang dipetakan ke dirinya (yang belum dipetakan tetap tampil).',
      'Pencarian bebas Master Posyandu dapat mencari berdasarkan nama/username kader.',
    ],
  },
  {
    id: '2026-12-23-ckg-kader-mapping-wilayah',
    date: '2026-12-23',
    title: 'Input CKG & POSBINDU kader mengikuti mapping wilayah Pengguna',
    items: [
      'Level Kader: Kelurahan & RW terkunci sesuai mapping akun; RT hanya dapat dipilih dari RT yang dipetakan (boleh lebih dari satu).',
      'Pilihan Nama Posyandu di form dan filter daftar dibatasi ke master posyandu pada wilayah/RW/RT mapping kader (master tanpa RW/RT tetap tampil).',
      'Pencarian & pemakaian ulang peserta mengikuti kelurahan/RW/RT mapping kader; daftar Master Posyandu kader juga dibatasi ke wilayahnya.',
    ],
  },
  {
    id: '2026-12-23-perbaikan-akses-modul-posyandu',
    date: '2026-12-23',
    title: 'Perbaikan akses modul CKG & POSBINDU untuk user Admin',
    items: [
      'Diperbaiki penyebab menu yang diberikan Super Admin tidak muncul: modul CKG & POSBINDU kini ikut tersimpan saat membuat/mengubah pengguna.',
      'Akses CKG & POSBINDU pada akun yang baru dibuat kini langsung dapat dibuka setelah login.',
    ],
  },
  {
    id: '2026-12-23-master-posyandu-rw-rt',
    date: '2026-12-23',
    title: 'Field RW & RT di Master Posyandu',
    items: [
      'Master Posyandu: form tambah/edit kini dilengkapi pilihan RW dan RT (bertartingkat mengikuti Wilayah → RW → RT).',
      'Tabel Master Posyandu menampilkan kolom RW dan RT; data lama tanpa RW/RT tetap tampil (“-”).',
      'Pencarian bebas Master Posyandu juga dapat mencari berdasarkan RW/RT.',
    ],
  },
  {
    id: '2026-12-23-ckg-detail-modal',
    date: '2026-12-23',
    title: 'Detail CKG & POSBINDU mengikuti pola Entry Data',
    items: [
      'Daftar CKG & POSBINDU kini punya tombol "Detail" (view only) di kolom Aksi, seperti modul Entry Data.',
      'Detail dibuka sebagai pop-up berisi seluruh isi record: identitas & lokasi, pemeriksaan kesehatan, perkawinan, merokok, riwayat penyakit/PTM, aktivitas, gigi, pola hidup, penglihatan/pendengaran/edukasi, dan pemeriksaan lansia.',
      'Tampilan detail baris lama (Lihat detail) digantikan pop-up agar konsisten di kedua modul.',
    ],
  },
  {
    id: '2026-12-23-ckg-posbindu-field-baru',
    date: '2026-12-23',
    title: 'Field baru CKG & POSBINDU (identitas, PTM, pola hidup, lansia)',
    items: [
      'Seksi 1: Sasaran Pasien (Baru/Lama) sebelum Tanggal Pemeriksaan; Umur otomatis (Tahun/Bulan/Hari) setelah Tanggal Lahir; Jenis Kelamin, Pendidikan, Pekerjaan, Golongan Darah.',
      'Riwayat PTM keluarga & diri sendiri, pola hidup (gula/garam/lemak berlebih, kurang buah-sayur, alkohol), kacamata (jenis & ukuran bila Ya), pendengaran kiri/kanan, edukasi, dan LILA.',
      'Pemeriksaan lansia: Tingkat Kemandirian otomatis D bila < 60 tahun (A/B/C bila ≥ 60), Hasil Skrining Sekilas aktif untuk ≥ 60 tahun.',
      'Semua field tersimpan di database, tampil di detail, bisa dicari (pencarian bebas), dan masuk Export Excel. Data lama tetap aman.',
    ],
  },
  {
    id: '2026-12-23-entry-kader-wilayah-lock',
    date: '2026-12-23',
    title: 'Entry Data kader: kunci wilayah & akses data wilayah terkait',
    items: [
      'Modul Entry Data (level Kader): Kelurahan/RW dikunci sesuai pemetaan akun, RT dibatasi ke RT yang dipetakan (seperti CKG & POSBINDU).',
      'Kader dapat melihat data Entry Data yang berelasi dengan wilayah/RW/RT pemetaannya, termasuk data yang diinput Admin/Super Admin pada wilayah tersebut.',
      'Kebijakan akses database (RLS) diperbarui agar akses kader Entry Data mengikuti pemetaan wilayah/RW/RT.',
    ],
  },
  {
    id: '2026-12-23-posyandu-no-telp',
    date: '2026-12-23',
    title: 'Kolom No. Telp/HP di CKG & POSBINDU',
    items: [
      'Form Data Identitas dan Lokasi (CKG & POSBINDU): ditambah kolom No. Telp/HP sebelum Alamat, dalam satu baris yang sama.',
      'Nomor telepon disimpan pada data peserta dan ikut terisi saat memilih peserta yang sudah terdaftar.',
    ],
  },
  {
    id: '2026-12-23-entry-detail-lokasi-default-kosong',
    date: '2026-12-23',
    title: 'Detail Entry Data & lokasi uji default kosong',
    items: [
      'Tabel Entry Data: tombol "Detail" (view only) untuk melihat data entry lengkap per KK (identitas + jawaban kuesioner) tanpa mengubah data.',
      'Modul Uji Air & Uji Udara: field Lokasi pengujian kini default kosong (tidak otomatis terpilih) saat tambah data baru.',
    ],
  },
  {
    id: '2026-12-23-ckg-posbindu-akses-kader',
    date: '2026-12-23',
    title: 'Akses Kader untuk CKG & POSBINDU (wilayah sendiri)',
    items: [
      'Role Kader kini dapat mengakses modul CKG & POSBINDU secara default (seperti Entry Data).',
      'Data CKG & POSBINDU kader dibatasi ke wilayah sendiri (kelurahan/RW terkunci, RT sesuai akun) dan setiap kader hanya melihat data pemeriksaan miliknya sendiri.',
      'Kebijakan akses database (RLS) diperketat agar data pemeriksaan kader tidak bisa dilihat kader lain.',
    ],
  },
  {
    id: '2026-12-22-rename-ckg-posbindu',
    date: '2026-12-22',
    title: 'Nama modul diubah menjadi CKG & POSBINDU',
    items: [
      'Modul "Pemeriksaan Posyandu" kini ditampilkan sebagai "CKG & POSBINDU" (menu, judul halaman, dan pilihan akses pengguna).',
      'Fungsi, data, dan master posyandu tetap sama — hanya nama tampilan modul yang berubah.',
    ],
  },
  {
    id: '2026-12-19-posyandu-seksi-opsional-kader',
    date: '2026-12-19',
    title: 'Pemeriksaan Posyandu: Seksi 2–9 opsional & akses kader mengikuti wilayah',
    items: [
      'Form Tambah Pemeriksaan: Seksi 2 s.d. 9 kini tidak wajib diisi — data bisa disimpan meski baru mengisi Identitas & Lokasi (Seksi 1).',
      'Role Kader dapat mengakses modul Pemeriksaan Posyandu (jika diberi akses oleh Super Admin), dengan skema seperti Entry Data: wilayah/kelurahan & RW terkunci sesuai akun, RT dipilih dari RT milik kader.',
      'Daftar & pencarian peserta kader otomatis dibatasi ke wilayah posyandu kader; data pemeriksaan kader tetap hanya milik sendiri.',
      'Perbaikan: menyimpan pemeriksaan tanpa memilih RW/RT tidak lagi gagal (kolom relasi kosong dikirim sebagai null).',
    ],
  },
  {
    id: '2026-12-19-lingkar-lengan-seksi2',
    date: '2026-12-19',
    title: 'Kolom Lingkar Lengan di Seksi 2 Pemeriksaan',
    items: [
      'Seksi 2 (Pemeriksaan Kesehatan): kolom baru "Lingkar Lengan (cm)" ditambahkan tepat setelah kolom Lingkar Perut.',
      'Nilai Lingkar Lengan tersimpan ke database (kolom arm_cm) dan tampil di detail baris daftar pemeriksaan (BB/TB/LP/LiLA).',
      'Export Excel menyertakan kolom "LiLA (cm)" setelah LP (cm).',
    ],
  },
  {
    id: '2026-12-19-aktivitas-fisik-multi-pilih',
    date: '2026-12-19',
    title: 'Aktivitas fisik harian boleh lebih dari satu',
    items: [
      'Seksi 6 (Aktivitas Fisik Harian): pilihan aktivitas kini berupa centang (checkbox), bukan radio — boleh pilih Memasak, Mencuci, Mengasuh Anak, dan/atau Mengangkat Beban sekaligus.',
      'Jumlah hari per minggu tetap satu kolom: total hari melakukan aktivitas yang dipilih.',
      'Daftar pemeriksaan menampilkan semua aktivitas yang dipilih, dipisah koma.',
      'Data lama (satu pilihan) tetap terbaca dan otomatis tampil tercentang saat diedit atau diduplikasi.',
    ],
  },
  {
    id: '2026-12-19-filter-daftar-posyandu-urutan',
    date: '2026-12-19',
    title: 'Urutan filter daftar posyandu disesuaikan',
    items: [
      'Baris pertama filter daftar kini: Wilayah Posyandu/Kelurahan, RW, RT, dan Nama Posyandu dalam satu baris.',
      'Kolom Pencarian dipindah setelah Tanggal Akhir (baris kedua) dan melebar mengisi sisa baris.',
      'Fungsi pencarian bebas tetap sama: mengetik langsung menyaring dan mengabaikan rentang tanggal.',
    ],
  },
  {
    id: '2026-12-19-identitas-posisi-presisi',
    date: '2026-12-19',
    title: 'Tata letak Data Identitas & Lokasi lebih presisi',
    items: [
      'Kolom "Cari peserta terdaftar" dipindah ke paling atas Seksi 1 — cari/pakai data lama dulu, baru isi sisanya.',
      'Tanggal Pemeriksaan, Wilayah Posyandu/Kelurahan, RW, dan RT kini dibuat dalam satu baris.',
      'Nama Lengkap, NIK, Tanggal Lahir, dan Alamat diatur lebarnya secara proporsional (nama & alamat lebih lebar; NIK & tanggal lahir lebih ramping).',
      'Di tablet menjadi 2 kolom dan di HP 1 kolom agar tetap nyaman diisi.',
    ],
  },
  {
    id: '2026-12-19-master-posyandu-pencarian-bebas',
    date: '2026-12-19',
    title: 'Pencarian bebas di Master Posyandu',
    items: [
      'Tab Master Posyandu kini punya kolom Pencarian Bebas: ketik nama atau wilayah, daftar langsung menyaring tanpa tombol tambahan.',
      'Ada juga filter Wilayah (Padasuka/Setiamanah), hitungan hasil, dan tombol Reset Pencarian.',
      'Setelah menambah/mengubah posyandu, pencarian direset agar data baru langsung terlihat.',
    ],
  },
  {
    id: '2026-12-18-daftar-posyandu-pola-entry',
    date: '2026-12-18',
    title: 'Daftar pemeriksaan mengikuti pola Entry Data',
    items: [
      'Filter daftar kini sama seperti Entry Data: Pencarian, Wilayah Posyandu/Kelurahan, RW, RT, Nama Posyandu, dan rentang tanggal — dengan ringkasan jumlah data.',
      'Checkbox per baris untuk memilih data: 1 baris untuk Duplicate, banyak baris untuk Hapus Terpilih (khusus Super Admin, dengan konfirmasi ketik HAPUS).',
      'Kolom disusun berkelompok (Nama+NIK, Posyandu, Lokasi) seperti Entry Data, plus tombol "Lihat detail" untuk membuka ringkasan lengkap pemeriksaan tanpa membuka form.',
      'Pagination 1.000 baris per halaman seperti Entry Data.',
    ],
  },
  {
    id: '2026-12-18-navigasi-form-posyandu',
    date: '2026-12-18',
    title: 'Navigasi form pemeriksaan lebih enak',
    items: [
      'Seksi 6 mengikuti pola seksi Olahraga: tanya "Melakukan aktivitas sehari-hari?" dulu — baru pilihan aktivitas dan jumlah hari bila dijawab Ya.',
      'Pilhan aktivitas memakai radio (pilih salah satu dari Memasak, Mencuci, Mengasuh Anak, Mengangkat Beban).',
      'Bilah navigasi bagian 1–9 kini lengket di atas: sekali klik langsung lompat ke bagian yang dituju, dan bagian aktif tersorot otomatis saat halaman digulir.',
      'Tombol Kembali/Simpan selalu terlihat di bawah layar selama mengisi form panjang.',
      'Bila validasi gagal, halaman otomatis digulir ke seksi yang harus diperbaiki.',
    ],
  },
  {
    id: '2026-12-18-format-seksi-aktivitas',
    date: '2026-12-18',
    title: 'Format seksi Aktivitas Fisik Harian diseragamkan',
    items: [
      'Label seksi 6 mengikuti gaya seksi Aktivitas Olahraga: "Aktivitas sehari-hari apa yang dilakukan?" dan "Apakah melakukan aktivitas tersebut?".',
      'Label "(pilih salah satu)" dan "Pilihan" yang generik dihapus agar konsisten dengan seksi lain.',
    ],
  },
  {
    id: '2026-12-18-tanggal-lahir-peserta',
    date: '2026-12-18',
    title: 'Field Tanggal Lahir pada data peserta',
    items: [
      'Bagian "Data Identitas dan Lokasi" kini punya field Tanggal Lahir.',
      'Tanggal lahir disimpan pada data peserta, jadi otomatis terpakai ulang untuk pemeriksaan berikutnya.',
      'Tanggal Lahir juga ikut tampil pada hasil Export Excel.',
    ],
  },
  {
    id: '2026-12-18-wilayah-posyandu-kelurahan',
    date: '2026-12-18',
    title: 'Field Wilayah & Kelurahan digabung',
    items: [
      'Field "Wilayah Posyandu" dan "Kelurahan" digabung menjadi satu: Wilayah Posyandu/Kelurahan.',
      'Memilih kelurahan otomatis menentukan wilayah posyandu (Padasuka/Setiamanah), lalu daftar posyandu, RW, dan RT menyesuaikan.',
      'Form jadi lebih ringkas tanpa kehilangan informasi apa pun.',
    ],
  },
  {
    id: '2026-12-18-urut-nama-posyandu',
    date: '2026-12-18',
    title: 'Urutan nama posyandu kini alami',
    items: [
      'Daftar nama posyandu urut secara alami: Melati 1, Melati 2A, Melati 2B, …, Melati 9, Melati 10A — bukan Melati 1, Melati 10, Melati 11.',
      'Berlaku di tabel Master Posyandu, dropdown pilihan posyandu pada form, dan filter posyandu.',
    ],
  },
  {
    id: '2026-12-18-aktivitas-fisik-pilihan-tunggal',
    date: '2026-12-18',
    title: 'Aktivitas Fisik Harian: pilih salah satu',
    items: [
      'Bagian 6 kini berupa SATU pilihan aktivitas (Memasak, Mencuci, Mengasuh Anak, Mengangkat Beban), bukan empat kolom terpisah.',
      'Setelah aktivitas dipilih, muncul pilihan Ya/Tidak/Lainnya — lalu jumlah hari (1–7) atau kolom keterangan sesuai jawaban.',
      'Perbaikan penyimpanan: field opsional yang kosong dikirim dengan benar, sehingga simpan pemeriksaan tidak lagi gagal.',
    ],
  },
  {
    id: '2026-12-18-tombol-minimalis',
    date: '2026-12-18',
    title: 'Tampilan tombol lebih minimalis',
    items: [
      'Semua tombol (Utama, Sekunder, Reset, Edit/Hapus, Keluar, Kembali/Simpan) kini lebih ramping dan seragam.',
      'Ukuran font 11,5–14 px dan padding jauh lebih kecil, sehingga tabel dan form terlihat lebih ringkas.',
      'Tombol tetap mudah di-tap di layar HP.',
    ],
  },
  {
    id: '2026-12-18-modul-posyandu',
    date: '2026-12-18',
    title: 'Modul Pemeriksaan Kesehatan Posyandu',
    items: [
      'Form pendataan identitas peserta: tanggal, wilayah posyandu, posyandu, kelurahan/RW/RT, nama, NIK 16 digit, dan alamat.',
      'NIK dicek agar tidak duplikat; peserta yang sudah terdaftar bisa dicari dan dipakai ulang untuk pemeriksaan berikutnya.',
      'Pemeriksaan kesehatan: berat/tinggi badan, lingkar perut, tekanan darah, gula darah, kolesterol, dan asam urat.',
      'Riwayat perkawinan & kehamilan, merokok, penyakit, aktivitas fisik, jalan kaki, olahraga, dan kesehatan gigi — kolom tambahan muncul otomatis sesuai pilihan.',
      'Master nama posyandu (Padasuka & Setiamanah) plus tabel daftar pemeriksaan dengan Edit, Hapus, dan Export Excel.',
      'Akses modul diatur Super Admin lewat form Pengguna, termasuk untuk kader.',
    ],
  },
  {
    id: '2026-12-15-pencarian-bebas',
    date: '2026-12-15',
    title: 'Pencarian bebas tanpa ubah filter tanggal',
    items: [
      'Ketik kata kunci, hasil langsung dicari di seluruh data — tidak perlu mengubah Tanggal Awal/Akhir dulu.',
      'Berlaku di Entry Data, Uji Air, Uji Udara, dan Hasil Pangan.',
      'Filter Kelurahan/RW/RT tetap berlaku; muncul penanda "pencarian mengabaikan rentang tanggal".',
      'Kolom pencarian dikosongkan → filter tanggal kembali berlaku.',
    ],
  },
  {
    id: '2026-12-14-kolom-catatan-udara',
    date: '2026-12-14',
    title: 'Kolom Catatan di Uji Udara',
    items: [
      'Kolom Catatan kini tampil di tabel data Uji Udara (sebelumnya hanya tersimpan, tidak tampil).',
      'Ekspor Excel Uji Udara ikut menyertakan Catatan.',
      'Filter Uji Air, Uji Udara, dan Hasil Pangan dirapikan agar seragam dengan Entry Data.',
    ],
  },
  {
    id: '2026-12-11-duplicate-entry',
    date: '2026-12-11',
    title: 'Fitur Duplicate Data',
    items: [
      'Centang tepat 1 baris lalu klik Duplicate — seluruh isi entry (Kartu Keluarga + kuesioner) tersalin ke form baru.',
      'Tanggal Entry otomatis hari ini, disorot oranye, dan kursor langsung fokus ke sana.',
      'Data sumber tidak berubah; tombol Simpan selalu membuat record baru dengan nomor urut baru.',
      'Ada pemberitahuan bila tidak ada atau lebih dari 1 baris dipilih.',
    ],
  },
  {
    id: '2026-12-11-login-dan-pwa',
    date: '2026-12-11',
    title: 'Perbaikan login & pembaruan aplikasi otomatis',
    items: [
      'Login yang gagal karena gangguan jaringan otomatis dicoba ulang sekali, dengan pesan yang benar (bukan langsung menyalahkan kata sandi).',
      'Aplikasi otomatis memuat versi terbaru saat dibuka — tidak lagi tertahan di versi lama dari cache PWA.',
      'Form Entry Data dibuat lebih ringkas (field & tombol lebih kecil).',
      'Error 406 pada info PKM di console sudah tidak muncul lagi.',
    ],
  },
]

const SEEN_KEY = 'sigesit.changelog.seen'

/** Entri yang belum dilihat pengguna (berdasarkan urutan CHANGELOG). */
export function unseenChangelogEntries(seenId: string | null): ChangelogEntry[] {
  if (seenId) {
    const index = CHANGELOG.findIndex((entry) => entry.id === seenId)
    // Penanda tidak ditemukan (entri lama terhapus) → anggap semua sudah dilihat
    // agar pengguna tidak kena pop up daftar panjang tanpa jalan keluar.
    if (index < 0) return []
    return CHANGELOG.slice(0, index)
  }
  // Belum pernah melihat apa pun (pengguna lama saat fitur ini diluncurkan):
  // tampilkan perubahan 10 hari terakhir saja supaya tidak langsung spam.
  const cutoff = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  return CHANGELOG.filter((entry) => entry.date >= cutoff).slice(0, 5)
}

export function readSeenChangelogId(): string | null {
  try {
    return window.localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

/** Tandai semua entri sebagai sudah dilihat (dipanggil saat tombol "Mengerti"). */
export function markAllChangelogSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, CHANGELOG[0]?.id ?? '')
  } catch {
    /* localStorage tidak tersedia: pop up akan muncul lagi di kunjungan berikutnya */
  }
}
