-- =====================================================
-- 032: Mentor position
-- =====================================================
-- Adds 'mentor' to positions.kind. Mentors have an account and a profile
-- page, show as "Mentor · <term>" on the Members page, and get no admin
-- access (sync_admin_roles only counts founder, president, vice_president
-- and head, so it needs no change).

ALTER TABLE public.positions DROP CONSTRAINT IF EXISTS positions_kind_check;
ALTER TABLE public.positions ADD CONSTRAINT positions_kind_check
  CHECK (kind IN ('founder', 'advisor', 'president', 'vice_president', 'head', 'mentor', 'member'));
