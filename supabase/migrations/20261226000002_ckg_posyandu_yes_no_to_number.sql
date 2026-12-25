-- CKG & POSYANDU (anak): jawaban Ya/Tidak pada blok "Pengukuran Pertumbuhan"
-- diubah menjadi angka: 1 = Ya, 2 = Tidak.
-- Kolom: Kelas Ibu Balita, Punya BPJS, Air Bersih, Jamban Sehat, Imunisasi,
--        Ada yang Merokok, Riwayat Kecacingan, Riwayat Ibu KEK, Penyakit Penyerta
-- Setiap kolom punya check constraint ('Ya','Tidak') sehingga harus dilepas
-- lebih dulu, nilai lama dikonversi, lalu dipasang constraint baru ('1','2').
DO $$
DECLARE col text;
BEGIN
  FOREACH col IN ARRAY ARRAY[
    'mother_toddler_class', 'has_bpjs', 'clean_water', 'healthy_latrine', 'immunization',
    'household_smoker', 'deworming_history', 'mother_kek_history', 'comorbid'
  ] LOOP
    EXECUTE format('ALTER TABLE ckg_visits DROP CONSTRAINT IF EXISTS %I', 'ckg_visits_' || col || '_check');

    EXECUTE format(
      'UPDATE ckg_visits
          SET %1$I = CASE lower(btrim(%1$I))
                        WHEN ''ya''   THEN ''1''
                        WHEN ''tidak'' THEN ''2''
                        ELSE %1$I
                      END
        WHERE %1$I IS NOT NULL
          AND lower(btrim(%1$I)) IN (''ya'', ''tidak'')',
      col
    );

    EXECUTE format(
      'ALTER TABLE ckg_visits ADD CONSTRAINT %I CHECK (%I IS NULL OR %I IN (''1'', ''2''))',
      'ckg_visits_' || col || '_check', col, col
    );
  END LOOP;
END $$;

COMMENT ON COLUMN ckg_visits.mother_toddler_class IS '1 = Ya, 2 = Tidak';
COMMENT ON COLUMN ckg_visits.has_bpjs IS '1 = Ya, 2 = Tidak';
COMMENT ON COLUMN ckg_visits.clean_water IS '1 = Ya, 2 = Tidak';
COMMENT ON COLUMN ckg_visits.healthy_latrine IS '1 = Ya, 2 = Tidak';
COMMENT ON COLUMN ckg_visits.immunization IS '1 = Ya, 2 = Tidak';
COMMENT ON COLUMN ckg_visits.household_smoker IS '1 = Ya, 2 = Tidak';
COMMENT ON COLUMN ckg_visits.deworming_history IS '1 = Ya, 2 = Tidak';
COMMENT ON COLUMN ckg_visits.mother_kek_history IS '1 = Ya, 2 = Tidak';
COMMENT ON COLUMN ckg_visits.comorbid IS '1 = Ya, 2 = Tidak';
