-- ============================================================
-- Modul Pendataan & Pemeriksaan Kesehatan Posyandu
--   1. posyandu               -> master nama posyandu (Padasuka/Setiamanah)
--   2. posyandu_participants  -> master peserta (NIK unik, bisa dipakai ulang)
--   3. posyandu_examinations   -> riwayat pemeriksaan kesehatan
-- ============================================================

-- ---------- 1. Master posyandu ----------
CREATE TABLE IF NOT EXISTS posyandu (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  wilayah TEXT NOT NULL CHECK (wilayah IN ('Padasuka', 'Setiamanah')),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_posyandu_wilayah_name
  ON posyandu (wilayah, name);

-- ---------- 2. Peserta / identitas ----------
CREATE TABLE IF NOT EXISTS posyandu_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nik TEXT NOT NULL,
  full_name TEXT NOT NULL,
  address TEXT NOT NULL DEFAULT '',
  kelurahan_id UUID,
  rw_id UUID,
  rt_id UUID,
  posyandu_id UUID REFERENCES posyandu (id) ON DELETE SET NULL,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT posyandu_participants_nik_len CHECK (char_length(nik) = 16)
);

-- NIK unik: mencegah duplikasi identitas peserta.
CREATE UNIQUE INDEX IF NOT EXISTS idx_posyandu_participants_nik
  ON posyandu_participants (nik);

CREATE INDEX IF NOT EXISTS idx_posyandu_participants_name
  ON posyandu_participants (lower(full_name));

CREATE INDEX IF NOT EXISTS idx_posyandu_participants_posyandu
  ON posyandu_participants (posyandu_id);

-- ---------- 3. Pemeriksaan kesehatan ----------
CREATE TABLE IF NOT EXISTS posyandu_examinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES posyandu_participants (id) ON DELETE CASCADE,
  exam_date DATE NOT NULL,
  wilayah TEXT NOT NULL DEFAULT '' CHECK (wilayah IN ('Padasuka', 'Setiamanah')),
  posyandu_id UUID REFERENCES posyandu (id) ON DELETE SET NULL,
  kelurahan_id UUID,
  rw_id UUID,
  rt_id UUID,
  address TEXT NOT NULL DEFAULT '',

  -- (2) Pemeriksaan kesehatan
  weight_kg NUMERIC(6, 2),
  height_cm NUMERIC(6, 2),
  waist_cm NUMERIC(6, 2),
  bp_sistolik INTEGER,
  bp_diastolik INTEGER,
  blood_sugar_type TEXT CHECK (blood_sugar_type IN ('Sewaktu', 'Puasa', 'Lainnya')),
  blood_sugar_note TEXT,          -- diisi bila "Lainnya"
  blood_sugar_result NUMERIC(8, 2),
  cholesterol NUMERIC(8, 2),
  uric_acid NUMERIC(8, 2),

  -- (3) Status perkawinan & kehamilan
  marital_status TEXT CHECK (marital_status IN ('Menikah', 'Belum Menikah', 'Cerai Mati', 'Cerai Hidup')),
  is_pregnant TEXT CHECK (is_pregnant IN ('Ya', 'Tidak')),
  pregnancy_plan TEXT CHECK (pregnancy_plan IN ('Ya', 'Tidak')),      -- bila tidak hamil
  kb_usage TEXT CHECK (kb_usage IN ('Ya', 'Tidak', 'Lainnya')),        -- bila tidak hamil
  kb_note TEXT,                                                        -- bila kb_usage = Lainnya

  -- (4) Riwayat merokok
  smoking_status TEXT CHECK (smoking_status IN ('Tidak Pernah Merokok', 'Pernah Merokok (15 Tahun Terakhir)', 'Merokok')),
  cigarettes_per_day INTEGER,
  cigarette_type TEXT CHECK (cigarette_type IN ('Elektrik', 'Konvensional', 'Keduanya')),
  household_smoker TEXT CHECK (household_smoker IN ('Ya', 'Tidak')),
  smoking_location TEXT CHECK (smoking_location IN ('Di Dalam Rumah', 'Di Luar Rumah', 'Keduanya')),

  -- (5) Riwayat penyakit
  cough_history TEXT CHECK (cough_history IN ('Tidak Pernah', 'Kurang dari 1 Minggu', 'Lebih dari 1 Minggu')),
  high_cholesterol TEXT CHECK (high_cholesterol IN ('Ya', 'Tidak')),
  leprosy TEXT CHECK (leprosy IN ('Ya', 'Tidak', 'Lainnya')),
  leprosy_note TEXT,
  skin_disease TEXT CHECK (skin_disease IN ('Ya', 'Tidak', 'Lainnya')),
  skin_disease_note TEXT,
  new_tb TEXT CHECK (new_tb IN ('Ya', 'Tidak', 'Lainnya')),
  new_tb_note TEXT,

  -- (6) Aktivitas fisik harian: 4 kegiatan x {status, hari(1-7), keterangan}
  --     [{ code: 'memasak'|'mencuci'|'mengasuh'|'beban', status, days, note }]
  physical_activities JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- (7) Aktivitas berjalan kaki
  walking TEXT CHECK (walking IN ('Ya', 'Tidak', 'Lainnya')),
  walking_freq INTEGER,
  walking_note TEXT,

  -- (8) Aktivitas olahraga
  exercise TEXT CHECK (exercise IN ('Ya', 'Tidak', 'Lainnya')),
  exercise_types JSONB NOT NULL DEFAULT '[]'::jsonb,  -- ['Senam Aerobik', ...]
  exercise_days INTEGER,
  exercise_note TEXT,

  -- (9) Pemeriksaan kesehatan gigi
  dental_caries TEXT CHECK (dental_caries IN ('Ya', 'Tidak', 'Lainnya')),
  caries_count INTEGER,
  caries_note TEXT,
  missing_teeth TEXT CHECK (missing_teeth IN ('Ya', 'Tidak', 'Lainnya')),
  missing_count INTEGER,
  missing_note TEXT,
  loose_teeth TEXT CHECK (loose_teeth IN ('Ya', 'Tidak', 'Lainnya')),
  loose_count INTEGER,
  loose_note TEXT,

  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_posyandu_examinations_participant
  ON posyandu_examinations (participant_id);

CREATE INDEX IF NOT EXISTS idx_posyandu_examinations_date
  ON posyandu_examinations (exam_date DESC);

CREATE INDEX IF NOT EXISTS idx_posyandu_examinations_posyandu
  ON posyandu_examinations (posyandu_id);

CREATE INDEX IF NOT EXISTS idx_posyandu_examinations_kelurahan
  ON posyandu_examinations (kelurahan_id);

-- ---------- updated_at otomatis ----------
CREATE OR REPLACE FUNCTION update_posyandu_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_posyandu_updated_at ON posyandu;
CREATE TRIGGER trg_posyandu_updated_at
  BEFORE UPDATE ON posyandu
  FOR EACH ROW EXECUTE FUNCTION update_posyandu_updated_at();

DROP TRIGGER IF EXISTS trg_posyandu_participants_updated_at ON posyandu_participants;
CREATE TRIGGER trg_posyandu_participants_updated_at
  BEFORE UPDATE ON posyandu_participants
  FOR EACH ROW EXECUTE FUNCTION update_posyandu_updated_at();

DROP TRIGGER IF EXISTS trg_posyandu_examinations_updated_at ON posyandu_examinations;
CREATE TRIGGER trg_posyandu_examinations_updated_at
  BEFORE UPDATE ON posyandu_examinations
  FOR EACH ROW EXECUTE FUNCTION update_posyandu_updated_at();

-- ---------- Row Level Security ----------
ALTER TABLE posyandu ENABLE ROW LEVEL SECURITY;
ALTER TABLE posyandu_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE posyandu_examinations ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['posyandu', 'posyandu_participants', 'posyandu_examinations'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "authenticated read %s" ON %I', t, t);
    EXECUTE format('CREATE POLICY "authenticated read %s" ON %I FOR SELECT TO authenticated USING (true)', t, t);

    EXECUTE format('DROP POLICY IF EXISTS "authenticated insert %s" ON %I', t, t);
    EXECUTE format('CREATE POLICY "authenticated insert %s" ON %I FOR INSERT TO authenticated WITH CHECK (true)', t, t);

    EXECUTE format('DROP POLICY IF EXISTS "authenticated update %s" ON %I', t, t);
    EXECUTE format('CREATE POLICY "authenticated update %s" ON %I FOR UPDATE TO authenticated USING (true) WITH CHECK (true)', t, t);

    EXECUTE format('DROP POLICY IF EXISTS "authenticated delete %s" ON %I', t, t);
    EXECUTE format('CREATE POLICY "authenticated delete %s" ON %I FOR DELETE TO authenticated USING (true)', t, t);
  END LOOP;
END $$;

-- ---------- Hak akses peran (Supabase memakai peran anon/authenticated) ----------
GRANT SELECT, INSERT, UPDATE, DELETE ON posyandu, posyandu_participants, posyandu_examinations TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
