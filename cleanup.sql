-- Optional. Requires pg_cron enabled and a role with access to this private table.
select cron.schedule('jsv-expire', '*/15 * * * *', $$
 update jsv_private.requests set state='expired', payload=null
 where payload is not null and created_at < now()-interval '24 hours';
 delete from jsv_private.requests where created_at < now()-interval '7 days';
$$);
