-- Riwayat PTM (keluarga & diri sendiri) pada CKG & POSBINDU menjadi multi
-- pilihan (boleh lebih dari satu) + tambah opsi "Hipertensi".
-- Disimpan sebagai JSONB array (pola sama dengan physical_activities /
-- exercise_types). Nilai lama satu pilihan dikonversi menjadi array satu
-- elemen; kosong/NULL menjadi array kosong.

ALTER TABLE posyandu_examinations
  DROP CONSTRAINT IF EXISTS posyandu_examinations_ptm_family_history_check,
  DROP CONSTRAINT IF EXISTS posyandu_examinations_ptm_self_history_check;

ALTER TABLE posyandu_examinations
  ALTER COLUMN ptm_family_history DROP DEFAULT,
  ALTER COLUMN ptm_family_history TYPE JSONB
    USING (
      CASE
        WHEN ptm_family_history IS NULL OR btrim(ptm_family_history) = '' THEN '[]'::jsonb
        ELSE jsonb_build_array(ptm_family_history)
      END
    ),
  ALTER COLUMN ptm_family_history SET DEFAULT '[]'::jsonb,
  ALTER COLUMN ptm_family_history SET NOT NULL,

  ALTER COLUMN ptm_self_history DROP DEFAULT,
  ALTER COLUMN ptm_self_history TYPE JSONB
    USING (
      CASE
        WHEN ptm_self_history IS NULL OR btrim(ptm_self_history) = '' THEN '[]'::jsonb
        ELSE jsonb_build_array(ptm_self_history)
      END
    ),
  ALTER COLUMN ptm_self_history SET DEFAULT '[]'::jsonb,
  ALTER COLUMN ptm_self_history SET NOT NULL;
