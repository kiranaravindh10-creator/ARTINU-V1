-- Undoes 025_storage_50mb.sql: image buckets back to 25 MB a file.
begin;
update storage.buckets
   set file_size_limit = 26214400
 where id in ('artworks', 'photographers', 'profiles', 'spaces', 'hero', 'featured',
              'cafes', 'collaborations', 'documents', 'invoices', 'thumbnails')
   and file_size_limit = 52428800;
commit;
