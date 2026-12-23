-- Master Posyandu: ganti pemetaan RW/RT dengan pemetaan Nama Kader.
-- Posyandu dipetakan ke kader penanggung jawabnya (kader_id).
-- Kolom rw_id/rt_id master dihapus (belum ada data terisi).
ALTER TABLE posyandu
  ADD COLUMN IF NOT EXISTS kader_id UUID;

ALTER TABLE posyandu
  DROP COLUMN IF EXISTS rw_id,
  DROP COLUMN IF EXISTS rt_id;

-- Admin dengan akses modul CKG/POSBINDU boleh membaca daftar kader
-- (id, nama, username) untuk pemetaan posyandu di Master Posyandu.
DROP POLICY IF EXISTS "read kader profiles for posyandu mapping" ON profiles;
CREATE POLICY "read kader profiles for posyandu mapping" ON profiles
  FOR SELECT TO authenticated
  USING (
    role = 'kader'
    AND public.has_module_access(auth.uid(), 'posyandu')
  );
