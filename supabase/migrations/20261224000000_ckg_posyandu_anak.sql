-- ============================================================
-- Modul CKG & POSYANDU (anak): pendataan sasaran anak, pengukuran
-- pertumbuhan, skrining kesehatan, dan monitoring pelayanan Posyandu.
--   1. ckg_parents   -> master orang tua / wali (No KK, NIK ortu, HP, alamat)
--   2. ckg_children  -> master anak (satu identitas anak; NIK unik)
--   3. ckg_visits    -> transaksi kunjungan: pengukuran + semua skrining
--                       dalam satu record atomik (tidak menimpa riwayat lama)
--   4. ckg_audit_log -> catatan create/update/delete (user, waktu, perubahan)
-- Wilayah memakai master existing (kelurahan/rw/rt); Posyandu memakai tabel
-- posyandu existing beserta mapping kader_id-nya.
-- ============================================================

-- ---------- 1. Master orang tua / wali ----------
CREATE TABLE IF NOT EXISTS ckg_parents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kk_number TEXT NOT NULL DEFAULT '' CHECK (char_length(kk_number) <= 16),
  nik TEXT NOT NULL DEFAULT '' CHECK (nik = '' OR char_length(nik) = 16),
  full_name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- NIK orang tua unik bila terisi (mencegah duplikasi master ortu).
CREATE UNIQUE INDEX IF NOT EXISTS idx_ckg_parents_nik
  ON ckg_parents (nik) WHERE nik <> '';

-- ---------- 2. Master anak ----------
CREATE TABLE IF NOT EXISTS ckg_children (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES ckg_parents (id) ON DELETE SET NULL,
  nik TEXT NOT NULL UNIQUE CHECK (char_length(nik) = 16),
  full_name TEXT NOT NULL DEFAULT '',
  birth_date DATE,
  gender TEXT CHECK (gender IN ('Laki-laki', 'Perempuan')),
  child_order INTEGER CHECK (child_order IS NULL OR child_order >= 1),
  -- Usia kehamilan ibu saat melahirkan & ukuran lahir (decimal, tidak negatif)
  pregnancy_age NUMERIC(5, 1) CHECK (pregnancy_age IS NULL OR pregnancy_age >= 0),
  birth_weight_kg NUMERIC(6, 2) CHECK (birth_weight_kg IS NULL OR birth_weight_kg >= 0),
  birth_length_cm NUMERIC(6, 2) CHECK (birth_length_cm IS NULL OR birth_length_cm >= 0),
  birth_head_circ_cm NUMERIC(6, 2) CHECK (birth_head_circ_cm IS NULL OR birth_head_circ_cm >= 0),
  kia TEXT CHECK (kia IN ('Ya', 'Tidak')),
  kia_small_baby TEXT CHECK (kia_small_baby IN ('Ya', 'Tidak')),
  imd TEXT CHECK (imd IN ('Ya', 'Tidak')),
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ckg_children_parent
  ON ckg_children (parent_id);
CREATE INDEX IF NOT EXISTS idx_ckg_children_name
  ON ckg_children (lower(full_name));

-- ---------- 3. Transaksi kunjungan (pengukuran + skrining) ----------
CREATE TABLE IF NOT EXISTS ckg_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  child_id UUID NOT NULL REFERENCES ckg_children (id) ON DELETE CASCADE,
  exam_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'final' CHECK (status IN ('draft', 'final')),
  patient_target TEXT CHECK (patient_target IN ('Baru', 'Lama')),
  wilayah TEXT NOT NULL DEFAULT '' CHECK (wilayah IN ('Padasuka', 'Setiamanah')),
  posyandu_id UUID REFERENCES posyandu (id) ON DELETE SET NULL,
  kelurahan_id UUID,
  rw_id UUID,
  rt_id UUID,
  -- Umur saat tanggal ukur (snapshot terhitung dari tanggal lahir)
  age_years INTEGER,
  age_months INTEGER,
  age_days INTEGER,

  -- (C) Pengukuran dan pertumbuhan
  body_length_cm NUMERIC(6, 2) CHECK (body_length_cm IS NULL OR body_length_cm >= 0),
  measuring_method TEXT CHECK (measuring_method IN ('1', '2')),
  weight_kg NUMERIC(6, 2) CHECK (weight_kg IS NULL OR weight_kg >= 0),
  vitamin_a TEXT CHECK (vitamin_a IN ('Merah', 'Biru')),
  asi_month_1 TEXT CHECK (asi_month_1 IN ('Ya', 'Tidak')),
  asi_month_2 TEXT CHECK (asi_month_2 IN ('Ya', 'Tidak')),
  asi_month_3 TEXT CHECK (asi_month_3 IN ('Ya', 'Tidak')),
  asi_month_4 TEXT CHECK (asi_month_4 IN ('Ya', 'Tidak')),
  asi_month_5 TEXT CHECK (asi_month_5 IN ('Ya', 'Tidak')),
  asi_month_6 TEXT CHECK (asi_month_6 IN ('Ya', 'Tidak')),
  arm_cm NUMERIC(6, 2) CHECK (arm_cm IS NULL OR arm_cm >= 0),
  head_circ_cm NUMERIC(6, 2) CHECK (head_circ_cm IS NULL OR head_circ_cm >= 0),
  mother_toddler_class TEXT CHECK (mother_toddler_class IN ('Ya', 'Tidak')),
  has_bpjs TEXT CHECK (has_bpjs IN ('Ya', 'Tidak')),
  clean_water TEXT CHECK (clean_water IN ('Ya', 'Tidak')),
  healthy_latrine TEXT CHECK (healthy_latrine IN ('Ya', 'Tidak')),
  immunization TEXT CHECK (immunization IN ('Ya', 'Tidak')),
  household_smoker TEXT CHECK (household_smoker IN ('Ya', 'Tidak')),
  deworming_history TEXT CHECK (deworming_history IN ('Ya', 'Tidak')),
  mother_kek_history TEXT CHECK (mother_kek_history IN ('Ya', 'Tidak')),
  comorbid TEXT CHECK (comorbid IN ('Ya', 'Tidak')),

  -- (D) Faktor risiko gula & penyakit
  blood_sugar_history TEXT CHECK (blood_sugar_history IN ('Ya', 'Tidak')),
  disability_status TEXT CHECK (disability_status IN ('Disabilitas', 'Non Disabilitas')),
  leprosy_status TEXT CHECK (leprosy_status IN ('Tidak Ada', 'Kusta', 'Bukan Kusta', 'Meragukan')),
  frambusia_status TEXT CHECK (frambusia_status IN ('Tidak Ada', 'Frambusia', 'Suspek Frambusia')),
  scabies_status TEXT CHECK (scabies_status IN ('Tidak Ada', 'Bukan Scabies', 'Meragukan', 'Scabies')),

  -- (E) Skrining telinga dan mata
  hearing_ability TEXT CHECK (hearing_ability IN ('Sesuai Umur', 'Ada Kemungkinan Penyimpangan')),
  vision_ability TEXT CHECK (vision_ability IN ('Baik', 'Kurang')),
  cerumen_impaction TEXT CHECK (cerumen_impaction IN ('Tidak Ada', 'Ada')),
  ear_infection TEXT CHECK (ear_infection IN ('Tidak Ada', 'Ada')),
  eye_condition TEXT CHECK (eye_condition IN ('Normal', 'Curiga Kelainan Mata')),

  -- (F) Skrining gigi anak
  caries_count INTEGER CHECK (caries_count IS NULL OR caries_count >= 0),

  -- (G) Skrining TB anak
  cough_status TEXT CHECK (cough_status IN ('Tidak Batuk', 'Ya - > 2 Minggu', 'Ya - < 2 Minggu')),
  weight_loss_2mo TEXT CHECK (weight_loss_2mo IN ('Tidak Ada', 'Ada')),
  prolonged_fever TEXT CHECK (prolonged_fever IN ('Tidak Ada', 'Ada')),
  lethargic TEXT CHECK (lethargic IN ('Tidak Ada', 'Ada')),
  lymph_node_enlargement TEXT CHECK (lymph_node_enlargement IN ('Tidak Ada', 'Ada')),
  chest_xray TEXT CHECK (chest_xray IN ('Tidak Ada', 'Ada')),

  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ckg_visits_child
  ON ckg_visits (child_id);
CREATE INDEX IF NOT EXISTS idx_ckg_visits_date
  ON ckg_visits (exam_date DESC);
CREATE INDEX IF NOT EXISTS idx_ckg_visits_posyandu
  ON ckg_visits (posyandu_id);
CREATE INDEX IF NOT EXISTS idx_ckg_visits_kelurahan
  ON ckg_visits (kelurahan_id);
CREATE INDEX IF NOT EXISTS idx_ckg_visits_status
  ON ckg_visits (status);

-- ---------- 4. Audit log ----------
CREATE TABLE IF NOT EXISTS ckg_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('parent', 'child', 'visit')),
  entity_id UUID NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete')),
  actor_id UUID,
  changes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ckg_audit_entity
  ON ckg_audit_log (entity_type, entity_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ckg_audit_actor
  ON ckg_audit_log (actor_id, created_at DESC);

-- ---------- updated_at otomatis (fungsi existing modul posyandu) ----------
DROP TRIGGER IF EXISTS trg_ckg_parents_updated_at ON ckg_parents;
CREATE TRIGGER trg_ckg_parents_updated_at
  BEFORE UPDATE ON ckg_parents
  FOR EACH ROW EXECUTE FUNCTION update_posyandu_updated_at();

DROP TRIGGER IF EXISTS trg_ckg_children_updated_at ON ckg_children;
CREATE TRIGGER trg_ckg_children_updated_at
  BEFORE UPDATE ON ckg_children
  FOR EACH ROW EXECUTE FUNCTION update_posyandu_updated_at();

DROP TRIGGER IF EXISTS trg_ckg_visits_updated_at ON ckg_visits;
CREATE TRIGGER trg_ckg_visits_updated_at
  BEFORE UPDATE ON ckg_visits
  FOR EACH ROW EXECUTE FUNCTION update_posyandu_updated_at();

-- ---------- Row Level Security ----------
ALTER TABLE ckg_parents ENABLE ROW LEVEL SECURITY;
ALTER TABLE ckg_children ENABLE ROW LEVEL SECURITY;
ALTER TABLE ckg_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE ckg_audit_log ENABLE ROW LEVEL SECURITY;

-- Orang tua: dapat dibaca admin modul, pembuatnya, atau kader pemilik
-- posyandu tempat anaknya diperiksa.
DROP POLICY IF EXISTS "ckg parents read" ON ckg_parents;
CREATE POLICY "ckg parents read" ON ckg_parents FOR SELECT TO authenticated
USING (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR EXISTS (
    SELECT 1 FROM ckg_children c
    WHERE c.parent_id = ckg_parents.id
      AND (
        c.created_by = auth.uid()
        OR EXISTS (
          SELECT 1 FROM ckg_visits v
          JOIN posyandu po ON po.id = v.posyandu_id
          WHERE v.child_id = c.id AND po.kader_id = auth.uid()
        )
      )
  )
);
DROP POLICY IF EXISTS "ckg parents insert" ON ckg_parents;
CREATE POLICY "ckg parents insert" ON ckg_parents FOR INSERT TO authenticated
WITH CHECK (has_module_access(auth.uid(), 'ckg_posyandu') OR created_by = auth.uid());
DROP POLICY IF EXISTS "ckg parents update" ON ckg_parents;
CREATE POLICY "ckg parents update" ON ckg_parents FOR UPDATE TO authenticated
USING (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR EXISTS (
    SELECT 1 FROM ckg_children c
    WHERE c.parent_id = ckg_parents.id
      AND (
        c.created_by = auth.uid()
        OR EXISTS (
          SELECT 1 FROM ckg_visits v
          JOIN posyandu po ON po.id = v.posyandu_id
          WHERE v.child_id = c.id AND po.kader_id = auth.uid()
        )
      )
  )
)
WITH CHECK (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR EXISTS (
    SELECT 1 FROM ckg_children c
    WHERE c.parent_id = ckg_parents.id
      AND (
        c.created_by = auth.uid()
        OR EXISTS (
          SELECT 1 FROM ckg_visits v
          JOIN posyandu po ON po.id = v.posyandu_id
          WHERE v.child_id = c.id AND po.kader_id = auth.uid()
        )
      )
  )
);
DROP POLICY IF EXISTS "ckg parents delete" ON ckg_parents;
CREATE POLICY "ckg parents delete" ON ckg_parents FOR DELETE TO authenticated
USING (has_module_access(auth.uid(), 'ckg_posyandu') OR created_by = auth.uid());

-- Anak: admin modul, pembuatnya, atau kader pemilik posyandu kunjungannya.
DROP POLICY IF EXISTS "ckg children read" ON ckg_children;
CREATE POLICY "ckg children read" ON ckg_children FOR SELECT TO authenticated
USING (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR EXISTS (
    SELECT 1 FROM ckg_visits v
    JOIN posyandu po ON po.id = v.posyandu_id
    WHERE v.child_id = ckg_children.id AND po.kader_id = auth.uid()
  )
);
DROP POLICY IF EXISTS "ckg children insert" ON ckg_children;
CREATE POLICY "ckg children insert" ON ckg_children FOR INSERT TO authenticated
WITH CHECK (has_module_access(auth.uid(), 'ckg_posyandu') OR created_by = auth.uid());
DROP POLICY IF EXISTS "ckg children update" ON ckg_children;
CREATE POLICY "ckg children update" ON ckg_children FOR UPDATE TO authenticated
USING (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR EXISTS (
    SELECT 1 FROM ckg_visits v
    JOIN posyandu po ON po.id = v.posyandu_id
    WHERE v.child_id = ckg_children.id AND po.kader_id = auth.uid()
  )
)
WITH CHECK (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR EXISTS (
    SELECT 1 FROM ckg_visits v
    JOIN posyandu po ON po.id = v.posyandu_id
    WHERE v.child_id = ckg_children.id AND po.kader_id = auth.uid()
  )
);
DROP POLICY IF EXISTS "ckg children delete" ON ckg_children;
CREATE POLICY "ckg children delete" ON ckg_children FOR DELETE TO authenticated
USING (has_module_access(auth.uid(), 'ckg_posyandu') OR created_by = auth.uid());

-- Kunjungan: admin modul, pembuatnya, atau kader pemilik posyandu tsb
-- (kader_posyandu_match dari modul CKG dan POSBINDU).
DROP POLICY IF EXISTS "ckg visits read" ON ckg_visits;
CREATE POLICY "ckg visits read" ON ckg_visits FOR SELECT TO authenticated
USING (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR kader_posyandu_match(auth.uid(), posyandu_id)
);
DROP POLICY IF EXISTS "ckg visits insert" ON ckg_visits;
CREATE POLICY "ckg visits insert" ON ckg_visits FOR INSERT TO authenticated
WITH CHECK (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR kader_posyandu_match(auth.uid(), posyandu_id)
);
DROP POLICY IF EXISTS "ckg visits update" ON ckg_visits;
CREATE POLICY "ckg visits update" ON ckg_visits FOR UPDATE TO authenticated
USING (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR kader_posyandu_match(auth.uid(), posyandu_id)
)
WITH CHECK (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR kader_posyandu_match(auth.uid(), posyandu_id)
);
DROP POLICY IF EXISTS "ckg visits delete" ON ckg_visits;
CREATE POLICY "ckg visits delete" ON ckg_visits FOR DELETE TO authenticated
USING (
  has_module_access(auth.uid(), 'ckg_posyandu')
  OR created_by = auth.uid()
  OR kader_posyandu_match(auth.uid(), posyandu_id)
);

-- Audit log: append-only. Dibaca admin/super_admin modul & aktornya sendiri.
DROP POLICY IF EXISTS "ckg audit read" ON ckg_audit_log;
CREATE POLICY "ckg audit read" ON ckg_audit_log FOR SELECT TO authenticated
USING (has_module_access(auth.uid(), 'ckg_posyandu') OR actor_id = auth.uid());
DROP POLICY IF EXISTS "ckg audit insert" ON ckg_audit_log;
CREATE POLICY "ckg audit insert" ON ckg_audit_log FOR INSERT TO authenticated
WITH CHECK (actor_id = auth.uid() OR has_module_access(auth.uid(), 'ckg_posyandu'));

GRANT SELECT, INSERT, UPDATE, DELETE ON ckg_parents, ckg_children, ckg_visits, ckg_audit_log TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
