-- Only for an empty disposable PostgreSQL database. Supabase provides these objects in production.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE SCHEMA storage;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS 'SELECT NULL::uuid';
CREATE TABLE storage.buckets(id text, public boolean);
CREATE TABLE storage.objects(bucket_id text);
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000001','storage-bot@behappy.invalid',now());
INSERT INTO storage.buckets VALUES ('behappy-photos',false);

BEGIN;
\ir ../postgres-schema.sql
COMMIT;
\ir ../runtime-access.sql
\ir ../runtime-access.sql

CREATE POLICY fixture_additional_read ON behappy.cycles FOR SELECT USING (true);
INSERT INTO behappy.rooms(id,since,zone,title) VALUES ('ours','2025-01-01','UTC','QA'),('other','2025-01-01','UTC','QA');
INSERT INTO behappy.members(id,room,name,token) VALUES ('a','ours','A','a'),('b','ours','B','b'),('c','other','C','c');
INSERT INTO behappy.cycles(member,room,data) VALUES ('a','ours','sample a'),('b','ours','sample b'),('c','other','sample c');
INSERT INTO behappy.cycle_summaries(member,room,summary) VALUES ('b','ours','shared b'),('c','other','shared c');
INSERT INTO behappy.likes(id,room,author,text,createdAt,request) VALUES ('m','ours','b','private note','2026-11-01','m');
DO $$
BEGIN
  IF has_schema_privilege('anon','behappy','USAGE') OR has_schema_privilege('authenticated','behappy','USAGE')
     OR has_table_privilege('anon','behappy.cycles','SELECT') OR has_table_privilege('authenticated','behappy.cycles','SELECT') THEN
    RAISE EXCEPTION 'Direct client access must be disabled';
  END IF;
END $$;
BEGIN;
SET LOCAL ROLE behappy_runtime;
SELECT set_config('behappy.member_id','a',true), set_config('behappy.room_id','ours',true);
DO $$
DECLARE n integer;
BEGIN
  IF (SELECT array_agg(member) FROM behappy.cycles) IS DISTINCT FROM ARRAY['a'] OR
     (SELECT array_agg(member) FROM behappy.cycle_summaries) IS DISTINCT FROM ARRAY['b'] OR
     EXISTS(SELECT 1 FROM behappy.likes) THEN RAISE EXCEPTION 'Incorrect private record visibility'; END IF;
  UPDATE behappy.cycle_summaries SET summary='sample b' WHERE member='b';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n<>0 THEN RAISE EXCEPTION 'Only the owner may edit a forecast'; END IF;
  INSERT INTO behappy.cycle_summaries VALUES ('a','ours','shared a');
  DELETE FROM behappy.cycle_summaries WHERE member='a';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n<>1 THEN RAISE EXCEPTION 'The owner must be able to revoke sharing'; END IF;
END $$;
COMMIT;
BEGIN;
SET LOCAL ROLE behappy_runtime;
DO $$
BEGIN
  IF EXISTS(SELECT 1 FROM behappy.cycles) OR EXISTS(SELECT 1 FROM behappy.cycle_summaries)
     THEN RAISE EXCEPTION 'Identity leaked to the next transaction'; END IF;
END $$;
COMMIT;
