-- ============================================================================
-- 027 - Keep the API awake on Render's free plan
--
-- A free Render web service goes to sleep after 15 minutes without a request,
-- and the next visitor waits about a minute while it wakes. Jobs the API runs
-- on a timer (the midnight birthday emails, the one-off mail check) also only
-- run while it is awake. Here the database asks the API's health check for a
-- reply every 10 minutes, so it never reaches 15 idle minutes.
--
-- Free-hours budget: one service awake all month uses at most 744 of the
-- workspace's 750 free instance hours (31 days x 24 h). That only fits while
-- it is the only free web service running in the Render workspace, which is
-- why artinu-api-preview is suspended. Adding another free Render service
-- means undoing this first.
--
-- After 026. Supabase Dashboard -> SQL Editor -> paste -> Run. Safe to re-run:
-- cron.schedule replaces the job of the same name.
-- Undo: database/rollbacks/027_keep_api_awake_down.sql
-- ============================================================================

create extension if not exists pg_net;
create extension if not exists pg_cron;

select cron.schedule(
  'artinu-keep-api-awake',
  '*/10 * * * *',
  $$select net.http_get(url := 'https://artinu-v1.onrender.com/api/health', timeout_milliseconds := 60000)$$
);
