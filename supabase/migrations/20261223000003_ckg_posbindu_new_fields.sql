-- Field tambahan Form Entry Data CKG dan POSBINDU.
-- Demografi stabil pasien disimpan di posyandu_participants; snapshot
-- pemeriksaan (riwayat, pola hidup, penglihatan, pendengaran, lansia)
-- disimpan di posyandu_examinations. Semua nullable agar data lama aman.

-- ---------- A. Identitas pasien (master peserta) ----------
ALTER TABLE posyandu_participants
  ADD COLUMN IF NOT EXISTS gender TEXT CHECK (gender IN ('Laki-Laki', 'Perempuan')),
  ADD COLUMN IF NOT EXISTS education_level TEXT CHECK (education_level IN (
    'SD/Sederajat', 'SMP/Sederajat', 'SMA/SMK/Sederajat',
    'D1', 'D3', 'D4', 'S1', 'S2', 'S3', '> S3'
  )),
  ADD COLUMN IF NOT EXISTS occupation TEXT CHECK (occupation IN (
    'Belum Bekerja', 'Buruh', 'Dokter/Bidan', 'Dosen/Guru', 'Ibu Rumah Tangga',
    'Karyawan/Pegawai', 'Pedagang/Wiraswasta', 'Pelajar', 'Pengemudi',
    'Pensiunan', 'PNS', 'TNI/POLRI', 'BUMN', 'Lainnya'
  )),
  ADD COLUMN IF NOT EXISTS blood_type TEXT CHECK (blood_type IN ('A', 'B', 'O', 'AB'));

-- ---------- B-H. Pemeriksaan (snapshot per kunjungan) ----------
ALTER TABLE posyandu_examinations
  -- A1. Sasaran pasien
  ADD COLUMN IF NOT EXISTS patient_target TEXT CHECK (patient_target IN ('Baru', 'Lama')),
  -- A2. Umur saat pemeriksaan (snapshot terhitung dari tanggal lahir)
  ADD COLUMN IF NOT EXISTS age_years INTEGER,
  ADD COLUMN IF NOT EXISTS age_months INTEGER,
  ADD COLUMN IF NOT EXISTS age_days INTEGER,
  -- B. Riwayat PTM (keluarga & diri sendiri terpisah)
  ADD COLUMN IF NOT EXISTS ptm_family_history TEXT CHECK (ptm_family_history IN (
    'Benjolan Abnormal Pada Payudara', 'Kolesterol Tinggi', 'Asma',
    'Diabetes', 'Kanker', 'Jantung', 'Stroke'
  )),
  ADD COLUMN IF NOT EXISTS ptm_self_history TEXT CHECK (ptm_self_history IN (
    'Benjolan Abnormal Pada Payudara', 'Kolesterol Tinggi', 'Asma',
    'Diabetes', 'Kanker', 'Jantung', 'Stroke'
  )),
  -- C. Pola hidup / faktor risiko
  ADD COLUMN IF NOT EXISTS excess_sugar TEXT CHECK (excess_sugar IN ('Ya', 'Tidak')),
  ADD COLUMN IF NOT EXISTS excess_salt TEXT CHECK (excess_salt IN ('Ya', 'Tidak')),
  ADD COLUMN IF NOT EXISTS excess_fat TEXT CHECK (excess_fat IN ('Ya', 'Tidak')),
  ADD COLUMN IF NOT EXISTS low_fruit_veg TEXT CHECK (low_fruit_veg IN ('Ya', 'Tidak')),
  ADD COLUMN IF NOT EXISTS alcohol_consumption TEXT CHECK (alcohol_consumption IN ('Ya', 'Tidak')),
  -- D. Penglihatan (jenis & ukuran hanya aktif bila Ya)
  ADD COLUMN IF NOT EXISTS uses_glasses TEXT CHECK (uses_glasses IN ('Ya', 'Tidak')),
  ADD COLUMN IF NOT EXISTS glasses_type TEXT CHECK (glasses_type IN (
    'Plus', 'Minus', 'Silindris', 'Progresif', 'Minus + Silindris'
  )),
  ADD COLUMN IF NOT EXISTS glasses_power NUMERIC(6, 2),
  -- E. Pendengaran (kiri & kanan independen)
  ADD COLUMN IF NOT EXISTS hearing_left TEXT CHECK (hearing_left IN ('Ya', 'Tidak')),
  ADD COLUMN IF NOT EXISTS hearing_right TEXT CHECK (hearing_right IN ('Ya', 'Tidak')),
  -- F. Edukasi (LILA memakai kolom existing arm_cm di Seksi 2 Pocm)
  ADD COLUMN IF NOT EXISTS education_given TEXT CHECK (education_given IN ('Ya', 'Tidak')),
  -- G-H. Lansia
  ADD COLUMN IF NOT EXISTS independence_level TEXT CHECK (independence_level IN ('A', 'B', 'C', 'D')),
  ADD COLUMN IF NOT EXISTS elderly_screening_result TEXT CHECK (elderly_screening_result IN (
    'DBN', 'Rujuk', 'Tidak Dilakukan Pemeriksaan'
  ));
