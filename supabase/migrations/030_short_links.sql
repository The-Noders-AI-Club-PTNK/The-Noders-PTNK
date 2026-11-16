-- =====================================================
-- 030: Short links
-- =====================================================
-- thenodersptnk.com/<slug> redirects to a long URL (a Google Form, a Drive
-- folder...). Admins manage them in /admin/links; the destination can change
-- while the printed short link stays the same.
--
-- Visitors never read the table: follow_short_link() looks the slug up,
-- counts the click and returns the destination. Requires 026 (is_admin).

BEGIN;

CREATE TABLE IF NOT EXISTS public.short_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  destination text NOT NULL,
  title text,
  is_active boolean NOT NULL DEFAULT true,
  clicks int NOT NULL DEFAULT 0,
  last_clicked_at timestamptz,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- lowercase words joined by single hyphens: form-tham-gia
  CONSTRAINT short_links_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 64),
  -- a full http(s) URL, or a path on this site (not //host, which leaves it)
  CONSTRAINT short_links_destination_format CHECK (destination ~ '^(https?://[^\s]+|/([^/\s][^\s]*)?)$')
);

ALTER TABLE public.short_links ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage short links" ON public.short_links;
CREATE POLICY "Admins manage short links" ON public.short_links
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.short_links TO authenticated;

CREATE OR REPLACE FUNCTION public.touch_short_link()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- clicks are counted by follow_short_link(), not by edits
  IF NEW.slug IS DISTINCT FROM OLD.slug OR NEW.destination IS DISTINCT FROM OLD.destination
     OR NEW.title IS DISTINCT FROM OLD.title OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS short_links_touch ON public.short_links;
CREATE TRIGGER short_links_touch BEFORE UPDATE ON public.short_links
  FOR EACH ROW EXECUTE FUNCTION public.touch_short_link();

-- Resolve a slug for a visitor: count the click, return where to go (or null).
CREATE OR REPLACE FUNCTION public.follow_short_link(p_slug text)
RETURNS text
LANGUAGE sql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.short_links
     SET clicks = clicks + 1, last_clicked_at = now()
   WHERE slug = lower(p_slug) AND is_active
  RETURNING destination;
$$;

REVOKE ALL ON FUNCTION public.follow_short_link(text) FROM public;
GRANT EXECUTE ON FUNCTION public.follow_short_link(text) TO anon, authenticated;

COMMIT;
