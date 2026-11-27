-- Enable pg_cron and pg_net in the Supabase dashboard first. In Vault, save
-- behappy_api_url (the https origin) and behappy_cron_secret (same as Render).
-- UTC 00:05 = 09:05 in Seoul. The second check retries a sleeping service.
select cron.schedule('behappy-morning-kst','5,20 0 * * *',$job$
  select net.http_post(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets where name='behappy_api_url'),'/') || '/internal/reminders',
    headers := jsonb_build_object('Authorization','Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='behappy_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 90000
  );
$job$);
