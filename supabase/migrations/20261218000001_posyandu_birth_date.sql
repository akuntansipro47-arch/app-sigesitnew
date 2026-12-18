-- Tanggal lahir sebagai bagian data identitas peserta posyandu
ALTER TABLE posyandu_participants
  ADD COLUMN IF NOT EXISTS birth_date DATE;

COMMENT ON COLUMN posyandu_participants.birth_date IS 'Tanggal lahir peserta (identitas), dipakai ulang untuk pemeriksaan berikutnya';
