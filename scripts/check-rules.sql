-- Checks the migration's access rules on a bare Postgres: scripts/check-rules.sh runs it.
-- The four lines below stand in for what Amplify provides; everything after them is the real migration.
create role anon; create role authenticated; create schema auth; create table auth."user" (id text primary key);
create function auth.uid() returns text language sql stable as $$ select nullif(current_setting('app.uid', true), '') $$;
grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
insert into auth."user" values ('asha'), ('ben');
\i :migration
create function pg_temp.must(ok boolean, what text) returns void language plpgsql as $$ begin if ok is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.refused(q text, what text) returns void language plpgsql as $$ begin begin execute q; exception when others then raise notice 'ok  % (%)', what, sqlstate; return; end; raise exception 'FAILED, was allowed: %', what; end $$;
grant execute on all functions in schema pg_temp to public;
do $$ begin execute 'grant usage on schema ' || (select nspname from pg_namespace where oid = pg_my_temp_schema()) || ' to public'; end $$;

set role authenticated; set app.uid = 'asha';
insert into public.doors (id, name, door_note) values ('00000000-0000-0000-0000-0000000000a1', 'Home', 'Ring once');
insert into public.steps (id, door_id, pos, turn, words, photo) values
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', 0, 'left', 'pharmacy', 'data:image/jpeg;base64,AA'),
  ('00000000-0000-0000-0000-0000000000b2', '00000000-0000-0000-0000-0000000000a1', 1, 'stop', 'door', 'data:image/jpeg;base64,AA');
insert into public.passes (door_id, secret_hash, label, expires_at, max_visits) values
  ('00000000-0000-0000-0000-0000000000a1', encode(sha256('secret-one'), 'hex'), 'Courier', now() + interval '1 day', 1),
  ('00000000-0000-0000-0000-0000000000a1', encode(sha256('secret-old'), 'hex'), 'Old', now() - interval '1 minute', null),
  ('00000000-0000-0000-0000-0000000000a1', encode(sha256('secret-week'), 'hex'), 'Week', now() + interval '7 days', null);

set app.uid = 'ben';
select pg_temp.must((select count(*) from public.doors) + (select count(*) from public.steps) + (select count(*) from public.passes) = 0, 'another owner sees no doors, steps or passes');
select pg_temp.refused($$insert into public.steps (door_id, pos, turn, photo) values ('00000000-0000-0000-0000-0000000000a1', 5, 'left', 'data:image/jpeg;base64,AA')$$, 'another owner cannot add a step to a door that is not theirs');
select pg_temp.refused($$insert into public.passes (door_id, secret_hash, expires_at) values ('00000000-0000-0000-0000-0000000000a1', repeat('a', 64), now() + interval '1 day')$$, 'another owner cannot make a link to a door that is not theirs');
with u as (update public.doors set name = 'mine now' returning 1) select pg_temp.must((select count(*) from u) = 0, 'another owner cannot rename it');

set app.uid = ''; set role anon;
select pg_temp.refused('select * from public.doors', 'a visitor cannot read doors'); select pg_temp.refused('select * from public.steps', 'a visitor cannot read steps'); select pg_temp.refused('select * from public.visits', 'a visitor cannot read visits');
select pg_temp.must(public.open_walk('wrong', 'visitor-key-number-one', 'hi')->>'problem' = 'unknown', 'a wrong secret opens nothing');
select pg_temp.must(public.open_walk('secret-old', 'visitor-key-number-one', 'hi')->>'problem' = 'ended', 'an expired link opens nothing');
create temp table w as select public.open_walk('secret-one', 'visitor-key-number-one', 'hi') as j;
select pg_temp.must(jsonb_array_length(j->'steps') = 2 and j->>'doorNote' = 'Ring once', 'a good link gives the steps in order') from w;
select pg_temp.must(not (j::text like '%asha%' or j::text like '%Home%' or j::text like '%Courier%'), 'it never gives the owner, the name of the place or the label') from w;
select public.mark_walk('visitor-key-number-one', '00000000-0000-0000-0000-0000000000b1', 'stuck', 9000, 0);
select public.mark_walk('visitor-key-number-one', '00000000-0000-0000-0000-0000000000b1', 'seen', 21000, 1);
select pg_temp.must((public.open_walk('secret-one', 'visitor-key-number-one', 'hi')->>'stepNo')::int = 1, 'a reload carries on from the same photo');
select pg_temp.must(public.open_walk('secret-one', 'visitor-key-number-two', 'hi')->>'problem' = 'full', 'a one-visit link refuses a second person');
select public.mark_walk('a-key-that-does-not-exist', '00000000-0000-0000-0000-0000000000b1', 'seen', 1, 1);
do $$ begin for i in 1..250 loop perform public.mark_walk('visitor-key-number-one', '00000000-0000-0000-0000-0000000000b1', 'stuck', 1, 0); end loop; end $$;
select public.mark_walk('visitor-key-number-one', '00000000-0000-0000-0000-0000000000b2', 'seen', 5, 2);

set role authenticated; set app.uid = 'asha';
select pg_temp.must((select count(*) from public.marks) = 200, 'one visit cannot fill the table');
select pg_temp.must((select lang from public.visits) = 'hi', 'the owner sees the visit');
select pg_temp.refused($$update public.visits set state = 'arrived'$$, 'not even the owner can rewrite a visit');
select pg_temp.refused($$update public.passes set expires_at = now() + interval '1 year'$$, 'a link cannot be quietly made longer');
update public.passes set closed = true where label = 'Week';
set role anon; set app.uid = '';
select pg_temp.must(public.open_walk('secret-week', 'visitor-key-number-three', 'en')->>'problem' = 'ended', 'an ended link stops working at once');
set role authenticated; set app.uid = 'asha'; delete from public.doors;
reset role; select pg_temp.must((select count(*) from public.steps) + (select count(*) from public.passes) + (select count(*) from public.visits) + (select count(*) from public.marks) = 0, 'deleting a place deletes everything about it');
