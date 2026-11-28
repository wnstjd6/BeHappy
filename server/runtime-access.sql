-- Run as the project owner after postgres-schema.sql and after creating the
-- confirmed Auth user storage-bot@behappy.invalid in this BeHappy project.
BEGIN;
DO $$
DECLARE
  bot uuid;
  t record;
BEGIN
  SELECT id INTO STRICT bot FROM auth.users
    WHERE email = 'storage-bot@behappy.invalid' AND email_confirmed_at IS NOT NULL;
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id='behappy-photos' AND NOT public) THEN
    RAISE EXCEPTION 'Create the private behappy-photos bucket first';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='behappy_runtime') THEN
    CREATE ROLE behappy_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='behappy_runtime'
      AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolbypassrls OR rolreplication))
      OR EXISTS (SELECT 1 FROM pg_auth_members WHERE member='behappy_runtime'::regrole) THEN
    RAISE EXCEPTION 'Use an unprivileged BeHappy runtime role';
  END IF;

  GRANT USAGE ON SCHEMA behappy TO behappy_runtime;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA behappy TO behappy_runtime;
  GRANT USAGE ON ALL SEQUENCES IN SCHEMA behappy TO behappy_runtime;
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='behappy' LOOP
    EXECUTE format('DROP POLICY IF EXISTS behappy_server ON behappy.%I', t.tablename);
    EXECUTE format('CREATE POLICY behappy_server ON behappy.%I TO behappy_runtime USING (true) WITH CHECK (true)', t.tablename);
  END LOOP;

  -- Avoid inherited direct client access even if someone granted it in the dashboard.
  REVOKE ALL ON SCHEMA behappy FROM PUBLIC, anon, authenticated;
  REVOKE ALL ON ALL TABLES IN SCHEMA behappy FROM PUBLIC, anon, authenticated;
  REVOKE ALL ON ALL SEQUENCES IN SCHEMA behappy FROM PUBLIC, anon, authenticated;
  REVOKE CREATE ON SCHEMA behappy FROM behappy_runtime;

  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='behappy' AND tableowner='behappy_runtime')
     OR EXISTS (SELECT 1 FROM pg_namespace WHERE nspname='behappy' AND nspowner='behappy_runtime'::regrole) THEN
    RAISE EXCEPTION 'Runtime must not own the application schema or its tables';
  END IF;
  -- Restrictive boundaries still apply alongside other permissive dashboard policies.
  DROP POLICY IF EXISTS behappy_owner ON behappy.likes;
  CREATE POLICY behappy_owner ON behappy.likes AS RESTRICTIVE TO behappy_runtime
    USING (author=current_setting('behappy.member_id',true) AND room=current_setting('behappy.room_id',true));
  DROP POLICY IF EXISTS behappy_owner ON behappy.letter_bookmarks;
  CREATE POLICY behappy_owner ON behappy.letter_bookmarks AS RESTRICTIVE TO behappy_runtime
    USING (member=current_setting('behappy.member_id',true));
  DROP POLICY IF EXISTS behappy_owner ON behappy.cycles;
  CREATE POLICY behappy_owner ON behappy.cycles AS RESTRICTIVE TO behappy_runtime
    USING (member=current_setting('behappy.member_id',true) AND room=current_setting('behappy.room_id',true));

  DROP POLICY IF EXISTS behappy_room ON behappy.cycle_summaries;
  CREATE POLICY behappy_room ON behappy.cycle_summaries AS RESTRICTIVE TO behappy_runtime
    USING (room=current_setting('behappy.room_id',true));
  DROP POLICY IF EXISTS behappy_insert_own ON behappy.cycle_summaries;
  CREATE POLICY behappy_insert_own ON behappy.cycle_summaries AS RESTRICTIVE FOR INSERT TO behappy_runtime
    WITH CHECK (member=current_setting('behappy.member_id',true));
  DROP POLICY IF EXISTS behappy_update_own ON behappy.cycle_summaries;
  CREATE POLICY behappy_update_own ON behappy.cycle_summaries AS RESTRICTIVE FOR UPDATE TO behappy_runtime
    USING (member=current_setting('behappy.member_id',true));
  DROP POLICY IF EXISTS behappy_delete_own ON behappy.cycle_summaries;
  CREATE POLICY behappy_delete_own ON behappy.cycle_summaries AS RESTRICTIVE FOR DELETE TO behappy_runtime
    USING (member=current_setting('behappy.member_id',true));

  DROP POLICY IF EXISTS behappy_photos_server ON storage.objects;
  EXECUTE format(
    'CREATE POLICY behappy_photos_server ON storage.objects FOR ALL TO authenticated
     USING (bucket_id=%L AND (SELECT auth.uid())=%L::uuid)
     WITH CHECK (bucket_id=%L AND (SELECT auth.uid())=%L::uuid)',
     'behappy-photos',bot,'behappy-photos',bot);
END $$;
COMMIT;
