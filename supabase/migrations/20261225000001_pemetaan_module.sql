-- ============================================================
-- Modul Pemetaan Data (lintas Entry Data, CKG & POSBINDU, CKG & POSYANDU)
-- Berdasarkan No. Kartu Keluarga (KK) dan NIK.
--
-- Modul ini bersifat BACA SAJA: admin yang diberi akses modul `pemetaan`
-- dapat membaca data dari ketiga modul untuk dicocokkan, tetapi tidak
-- mendapat hak tulis pada modul yang tidak diberikan.
-- ============================================================

-- ---------- 1. Hak baca lintas modul untuk akses `pemetaan` ----------
DROP POLICY IF EXISTS "pemetaan read entries" ON public.entries;
CREATE POLICY "pemetaan read entries" ON public.entries
  FOR SELECT TO authenticated
  USING (public.has_module_access(auth.uid(), 'pemetaan'));

DROP POLICY IF EXISTS "pemetaan read family_cards" ON public.family_cards;
CREATE POLICY "pemetaan read family_cards" ON public.family_cards
  FOR SELECT TO authenticated
  USING (public.has_module_access(auth.uid(), 'pemetaan'));

DROP POLICY IF EXISTS "pemetaan read posyandu_participants" ON public.posyandu_participants;
CREATE POLICY "pemetaan read posyandu_participants" ON public.posyandu_participants
  FOR SELECT TO authenticated
  USING (public.has_module_access(auth.uid(), 'pemetaan'));

DROP POLICY IF EXISTS "pemetaan read posyandu_examinations" ON public.posyandu_examinations;
CREATE POLICY "pemetaan read posyandu_examinations" ON public.posyandu_examinations
  FOR SELECT TO authenticated
  USING (public.has_module_access(auth.uid(), 'pemetaan'));

DROP POLICY IF EXISTS "pemetaan read ckg_parents" ON public.ckg_parents;
CREATE POLICY "pemetaan read ckg_parents" ON public.ckg_parents
  FOR SELECT TO authenticated
  USING (public.has_module_access(auth.uid(), 'pemetaan'));

DROP POLICY IF EXISTS "pemetaan read ckg_children" ON public.ckg_children;
CREATE POLICY "pemetaan read ckg_children" ON public.ckg_children
  FOR SELECT TO authenticated
  USING (public.has_module_access(auth.uid(), 'pemetaan'));

DROP POLICY IF EXISTS "pemetaan read ckg_visits" ON public.ckg_visits;
CREATE POLICY "pemetaan read ckg_visits" ON public.ckg_visits
  FOR SELECT TO authenticated
  USING (public.has_module_access(auth.uid(), 'pemetaan'));

-- ---------- 2. RPC daftar petugas untuk nama penginput ----------
CREATE OR REPLACE FUNCTION public.pemetaan_officers()
RETURNS TABLE(id uuid, full_name text, username text, role text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $function$
  SELECT p.id, p.full_name, p.username, p.role::text
  FROM public.profiles p
  WHERE public.has_module_access(auth.uid(), 'pemetaan')
  ORDER BY p.full_name;
$function$;

REVOKE ALL ON FUNCTION public.pemetaan_officers() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.pemetaan_officers() TO authenticated;

-- ---------- 3. RPC jawaban kuesioner Entry Data juga untuk modul pemetaan ----------
CREATE OR REPLACE FUNCTION public.export_questionnaire_responses(p_card_ids uuid[])
RETURNS TABLE(family_card_id uuid, question_code text, answer boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $function$
  SELECT qr.family_card_id, qr.question_code, qr.answer
  FROM public.questionnaire_responses qr
  JOIN public.family_cards fc ON fc.id = qr.family_card_id
  JOIN public.entries e ON e.id = fc.entry_id
  WHERE qr.family_card_id = ANY(p_card_ids)
    AND (
      public.has_module_access(auth.uid(), 'entry')
      OR public.has_module_access(auth.uid(), 'pemetaan')
      OR e.created_by = auth.uid()
      OR public.kader_entry_area_match(auth.uid(), e.kelurahan_id, e.rw_id, e.rt_id)
    );
$function$;

REVOKE ALL ON FUNCTION public.export_questionnaire_responses(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.export_questionnaire_responses(uuid[]) TO authenticated;

NOTIFY pgrst, 'reload schema';
