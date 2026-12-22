-- Allow kader to access Entry Data rows that match their mapped wilayah/RW/RT
-- (including rows created by admin/super_admin), similar to CKG/POSBINDU wilayah lock.

CREATE OR REPLACE FUNCTION public.kader_entry_area_match(
  uid uuid,
  p_kelurahan_id text,
  p_rw_id text,
  p_rt_id text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = uid
      AND p.is_active = true
      AND p.role = 'kader'
      AND (p.kelurahan_id IS NULL OR p.kelurahan_id::text = p_kelurahan_id)
      AND (p.rw_id IS NULL OR p.rw_id::text = p_rw_id)
      AND (
        (p.rt_ids IS NOT NULL AND array_length(p.rt_ids, 1) > 0 AND p_rt_id = ANY(p.rt_ids))
        OR (p.rt_id IS NOT NULL AND p.rt_id::text = p_rt_id)
        OR ((p.rt_ids IS NULL OR array_length(p.rt_ids, 1) IS NULL) AND p.rt_id IS NULL)
      )
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_access_entry(uid uuid, entry_uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.entries e
    WHERE e.id = entry_uid
      AND (
        public.has_module_access(uid, 'entry')
        OR e.created_by = uid
        OR public.kader_entry_area_match(uid, e.kelurahan_id, e.rw_id, e.rt_id)
      )
  );
$function$;

DROP POLICY IF EXISTS "authorized users read entries" ON entries;
CREATE POLICY "authorized users read entries" ON entries FOR SELECT TO authenticated
USING (
  has_module_access(auth.uid(), 'entry'::text)
  OR (created_by = auth.uid())
  OR public.kader_entry_area_match(auth.uid(), kelurahan_id, rw_id, rt_id)
);

DROP POLICY IF EXISTS "authorized users insert entries" ON entries;
CREATE POLICY "authorized users insert entries" ON entries FOR INSERT TO authenticated
WITH CHECK (
  has_module_access(auth.uid(), 'entry'::text)
  OR ((created_by = auth.uid()) AND (officer_id = auth.uid()))
);

DROP POLICY IF EXISTS "authorized users update entries" ON entries;
CREATE POLICY "authorized users update entries" ON entries FOR UPDATE TO authenticated
USING (
  has_module_access(auth.uid(), 'entry'::text)
  OR (created_by = auth.uid())
  OR public.kader_entry_area_match(auth.uid(), kelurahan_id, rw_id, rt_id)
)
WITH CHECK (
  has_module_access(auth.uid(), 'entry'::text)
  OR (created_by = auth.uid())
  OR public.kader_entry_area_match(auth.uid(), kelurahan_id, rw_id, rt_id)
);

DROP POLICY IF EXISTS "authorized users delete entries" ON entries;
CREATE POLICY "authorized users delete entries" ON entries FOR DELETE TO authenticated
USING (
  has_module_access(auth.uid(), 'entry'::text)
  OR (created_by = auth.uid())
  OR public.kader_entry_area_match(auth.uid(), kelurahan_id, rw_id, rt_id)
);
