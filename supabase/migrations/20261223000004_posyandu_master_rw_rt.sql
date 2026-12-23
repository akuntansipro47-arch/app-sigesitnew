-- Master Posyandu: tambahkan pemetaan RW & RT (nullable, data lama tetap aman).
ALTER TABLE posyandu
  ADD COLUMN IF NOT EXISTS rw_id UUID,
  ADD COLUMN IF NOT EXISTS rt_id UUID;
