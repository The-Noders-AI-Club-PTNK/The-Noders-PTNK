-- =====================================================
-- 031: Allow pinning a single published post to the homepage hero
-- =====================================================
-- Reuses public.posts.featured (added in 009_create_posts_system.sql) so at
-- most one post can be pinned to the homepage hero at a time.

CREATE UNIQUE INDEX IF NOT EXISTS idx_posts_single_hero_featured
  ON public.posts (featured)
  WHERE featured = true;
