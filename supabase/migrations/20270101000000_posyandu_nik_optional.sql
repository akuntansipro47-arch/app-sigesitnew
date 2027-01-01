-- ============================================================
-- CKG & POSBINDU: NIK peserta menjadi opsional / disarankan.
-- NIK kosong ('') diizinkan; keunikan NIK hanya berlaku untuk NIK terisi.
-- Data lama tidak diubah.
-- ============================================================

ALTER TABLE posyandu_participants ALTER COLUMN nik SET DEFAULT '';

ALTER TABLE posyandu_participants
  DROP CONSTRAINT IF EXISTS posyandu_participants_nik_len;
ALTER TABLE posyandu_participants
  ADD CONSTRAINT posyandu_participants_nik_len
  CHECK (nik = '' OR char_length(nik) = 16);

DROP INDEX IF EXISTS idx_posyandu_participants_nik;
CREATE UNIQUE INDEX idx_posyandu_participants_nik
  ON posyandu_participants (nik)
  WHERE nik <> '';
