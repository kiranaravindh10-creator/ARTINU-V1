-- Undo 027: stop asking the API for a reply every 10 minutes, so it sleeps
-- after 15 idle minutes again. The pg_net and pg_cron extensions stay
-- installed; nothing else uses this job.
select cron.unschedule('artinu-keep-api-awake');
