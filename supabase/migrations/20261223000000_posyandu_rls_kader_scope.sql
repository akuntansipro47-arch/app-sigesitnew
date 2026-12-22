-- Tighten RLS for CKG/POSBINDU (posyandu) so kader only sees own exam data.
-- Mirrors entries policy: admin/super_admin with module access see all;
-- kader (authenticated) sees only rows they created (created_by = auth.uid()).

-- Master posyandu: readable by all authenticated (reference list), managed by module access.
DROP POLICY IF EXISTS "authenticated read posyandu" ON posyandu;
CREATE POLICY "authenticated read posyandu" ON posyandu FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "authenticated insert posyandu" ON posyandu;
CREATE POLICY "authenticated insert posyandu" ON posyandu FOR INSERT TO authenticated WITH CHECK (public.has_module_access(auth.uid(), 'posyandu'));
DROP POLICY IF EXISTS "authenticated update posyandu" ON posyandu;
CREATE POLICY "authenticated update posyandu" ON posyandu FOR UPDATE TO authenticated USING (public.has_module_access(auth.uid(), 'posyandu')) WITH CHECK (public.has_module_access(auth.uid(), 'posyandu'));
DROP POLICY IF EXISTS "authenticated delete posyandu" ON posyandu;
CREATE POLICY "authenticated delete posyandu" ON posyandu FOR DELETE TO authenticated USING (public.has_module_access(auth.uid(), 'posyandu'));

-- Participants: kader can read own + same-wilayah participants (needed for NIK reuse within wilayah)
-- and can write own. Admin/super_admin with module access can manage all.
DROP POLICY IF EXISTS "authenticated read posyandu_participants" ON posyandu_participants;
CREATE POLICY "authenticated read posyandu_participants" ON posyandu_participants FOR SELECT TO authenticated
USING (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
  OR kelurahan_id = (SELECT kelurahan_id FROM public.profiles WHERE id = auth.uid())
);
DROP POLICY IF EXISTS "authenticated insert posyandu_participants" ON posyandu_participants;
CREATE POLICY "authenticated insert posyandu_participants" ON posyandu_participants FOR INSERT TO authenticated
WITH CHECK (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
);
DROP POLICY IF EXISTS "authenticated update posyandu_participants" ON posyandu_participants;
CREATE POLICY "authenticated update posyandu_participants" ON posyandu_participants FOR UPDATE TO authenticated
USING (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
  OR kelurahan_id = (SELECT kelurahan_id FROM public.profiles WHERE id = auth.uid())
)
WITH CHECK (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
  OR kelurahan_id = (SELECT kelurahan_id FROM public.profiles WHERE id = auth.uid())
);
DROP POLICY IF EXISTS "authenticated delete posyandu_participants" ON posyandu_participants;
CREATE POLICY "authenticated delete posyandu_participants" ON posyandu_participants FOR DELETE TO authenticated
USING (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
);

-- Examinations: kader sees ONLY own data; admin/super_admin with module access see all.
DROP POLICY IF EXISTS "authenticated read posyandu_examinations" ON posyandu_examinations;
CREATE POLICY "authenticated read posyandu_examinations" ON posyandu_examinations FOR SELECT TO authenticated
USING (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
);
DROP POLICY IF EXISTS "authenticated insert posyandu_examinations" ON posyandu_examinations;
CREATE POLICY "authenticated insert posyandu_examinations" ON posyandu_examinations FOR INSERT TO authenticated
WITH CHECK (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
);
DROP POLICY IF EXISTS "authenticated update posyandu_examinations" ON posyandu_examinations;
CREATE POLICY "authenticated update posyandu_examinations" ON posyandu_examinations FOR UPDATE TO authenticated
USING (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
)
WITH CHECK (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
);
DROP POLICY IF EXISTS "authenticated delete posyandu_examinations" ON posyandu_examinations;
CREATE POLICY "authenticated delete posyandu_examinations" ON posyandu_examinations FOR DELETE TO authenticated
USING (
  public.has_module_access(auth.uid(), 'posyandu')
  OR created_by = auth.uid()
);
