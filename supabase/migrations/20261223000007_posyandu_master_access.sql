-- Master Posyandu: akses TULIS dipisah dari akses modul CKG dan POSBINDU.
-- Admin hanya dapat menambah/mengubah/menghapus daftar nama posyandu bila
-- diberi akses "Master Posyandu" (module_access.posyandu_master = true) di
-- modul Pengguna. Pembacaan tetap terbuka bagi pengguna terautentikasi karena
-- daftar posyandu dipakai sebagai pilihan pada form pemeriksaan.

DROP POLICY IF EXISTS "authenticated insert posyandu" ON posyandu;
CREATE POLICY "authenticated insert posyandu" ON posyandu
  FOR INSERT TO authenticated
  WITH CHECK (public.has_module_access(auth.uid(), 'posyandu_master'));

DROP POLICY IF EXISTS "authenticated update posyandu" ON posyandu;
CREATE POLICY "authenticated update posyandu" ON posyandu
  FOR UPDATE TO authenticated
  USING (public.has_module_access(auth.uid(), 'posyandu_master'))
  WITH CHECK (public.has_module_access(auth.uid(), 'posyandu_master'));

DROP POLICY IF EXISTS "authenticated delete posyandu" ON posyandu;
CREATE POLICY "authenticated delete posyandu" ON posyandu
  FOR DELETE TO authenticated
  USING (public.has_module_access(auth.uid(), 'posyandu_master'));
