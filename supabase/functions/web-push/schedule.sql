-- Run once in the SQL editor after provisioning the Edge Function and Vault.
create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name='skey_push_url'
    and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/web-push$')
    or not exists (select 1 from vault.decrypted_secrets where name='skey_push_cron' and length(decrypted_secret)>=32)
  then raise exception 'Missing or invalid Web Push secrets'; end if;
end $$;

select cron.schedule('skey-web-push', '* * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='skey_push_url'),
    headers := jsonb_build_object('Content-Type','application/json','x-skey-cron',
      (select decrypted_secret from vault.decrypted_secrets where name='skey_push_cron')),
    body := '{}'::jsonb, timeout_milliseconds := 45000
  ) where exists(select 1 from public.web_push_devices);
$job$);

select cron.schedule('skey-push-cleanup', '20 3 * * *', $job$
  delete from public.web_push_deliveries where attempted_at < now() - interval '30 days';
$job$);
