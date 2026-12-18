-- Tambah kolom Lingkar Lengan (LiLA) pada Pemeriksaan Kesehatan Posyandu,
-- ditampilkan setelah Lingkar Perut (waist_cm) di Seksi 2.
ALTER TABLE posyandu_examinations
  ADD COLUMN IF NOT EXISTS arm_cm NUMERIC(6, 2);
