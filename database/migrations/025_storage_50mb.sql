-- ============================================================================
-- 025 - Photographs up to 50 MB each
--
-- The image buckets were capped at 25 MB a file. The API now accepts a
-- photograph of up to 50 MB (sent as raw bytes, one per request - see
-- server/src/services/photo-staging.service.ts), so the buckets have to take
-- the same. Allowed types are unchanged. Only ever raises a limit; a bucket
-- already above 50 MB is left alone.
--
-- After 024. Supabase Dashboard -> SQL Editor -> paste -> Run, or
--   psql -X -v ON_ERROR_STOP=1 -f database/migrations/025_storage_50mb.sql
-- One transaction. Safe to re-run. Undo: database/rollbacks/025_storage_50mb_down.sql
-- ============================================================================

begin;

update storage.buckets
   set file_size_limit = 52428800
 where id in ('artworks', 'photographers', 'profiles', 'spaces', 'hero', 'featured',
              'cafes', 'collaborations', 'documents', 'invoices', 'thumbnails')
   and (file_size_limit is not null and file_size_limit < 52428800);

commit;
