-- CKG dan POSBINDU: kader dapat melihat (dan mengelola) data pemeriksaan pada
-- posyandu yang dipetakan ke dirinya lewat Master Posyandu, termasuk data yang
-- diinput super_admin/admin "membantu" kader tersebut.
-- Data kader lain (posyandu dipetakan ke kader lain) tetap tidak terlihat.

CREATE OR REPLACE FUNCTION public.kader_posyandu_match(uid uuid, p_posyandu_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p_posyandu_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.posyandu po
    WHERE po.id = p_posyandu_id
      AND po.kader_id IS NOT NULL
      AND po.kader_id = uid
  );
$function$;

DROP POLICY IF EXISTS "authenticated read posyandu_examinations" ON posyandu_examinations;
CREATE POLICY "authenticated read posyandu_examinations" ON posyandu_examinations
  FOR SELECT TO authenticated
  USING (
    has_module_access(auth.uid(), 'posyandu')
    OR created_by = auth.uid()
    OR public.kader_posyandu_match(auth.uid(), posyandu_id)
  );

DROP POLICY IF EXISTS "authenticated update posyandu_examinations" ON posyandu_examinations;
CREATE POLICY "authenticated update posyandu_examinations" ON posyandu_examinations
  FOR UPDATE TO authenticated
  USING (
    has_module_access(auth.uid(), 'posyandu')
    OR created_by = auth.uid()
    OR public.kader_posyandu_match(auth.uid(), posyandu_id)
  )
  WITH CHECK (
    has_module_access(auth.uid(), 'posyandu')
    OR created_by = auth.uid()
    OR public.kader_posyandu_match(auth.uid(), posyandu_id)
  );

DROP POLICY IF EXISTS "authenticated delete posyandu_examinations" ON posyandu_examinations;
CREATE POLICY "authenticated delete posyandu_examinations" ON posyandu_examinations
  FOR DELETE TO authenticated
  USING (
    has_module_access(auth.uid(), 'posyandu')
    OR created_by = auth.uid()
    OR public.kader_posyandu_match(auth.uid(), posyandu_id)
  );
