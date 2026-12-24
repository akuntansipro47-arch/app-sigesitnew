-- RPC untuk export detail Entry Data: mengambil jawaban kuesioner milik
-- kartu keluarga terpilih secara set-based di server (jauh lebih cepat
-- daripada ribuan query per batch dari browser).
-- Akses tetap ditegakkan di dalam fungsi dengan aturan yang sama seperti
-- RLS questionnaire_responses: admin/super_admin modul Entry Data melihat
-- semua; pengguna lain hanya jawaban pada entry miliknya / wilayah mapping-nya.
CREATE OR REPLACE FUNCTION public.export_questionnaire_responses(p_card_ids uuid[])
RETURNS TABLE(family_card_id uuid, question_code text, answer boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT qr.family_card_id, qr.question_code, qr.answer
  FROM public.questionnaire_responses qr
  JOIN public.family_cards fc ON fc.id = qr.family_card_id
  JOIN public.entries e ON e.id = fc.entry_id
  WHERE qr.family_card_id = ANY(p_card_ids)
    AND (
      public.has_module_access(auth.uid(), 'entry')
      OR e.created_by = auth.uid()
      OR public.kader_entry_area_match(auth.uid(), e.kelurahan_id, e.rw_id, e.rt_id)
    );
$function$;

REVOKE ALL ON FUNCTION public.export_questionnaire_responses(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.export_questionnaire_responses(uuid[]) TO authenticated;
