-- CKG & POSBINDU: field No. KK pada master peserta (setelah Nama Lengkap).
-- Dipakai untuk menampilkan No. KK peserta dan memperkuat pemetaan lintas modul
-- (Entry Data ↔ CKG & POSBINDU ↔ CKG & POSYANDU) berdasarkan No. KK.
ALTER TABLE posyandu_participants ADD COLUMN IF NOT EXISTS kk_number text;

COMMENT ON COLUMN posyandu_participants.kk_number IS
  'Nomor Kartu Keluarga peserta (maksimal 16 digit angka, opsional).';

CREATE INDEX IF NOT EXISTS posyandu_participants_kk_number_idx
  ON posyandu_participants (kk_number)
  WHERE kk_number IS NOT NULL AND kk_number <> '';
