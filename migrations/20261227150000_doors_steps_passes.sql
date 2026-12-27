-- Blue Gate. Owners see only their own rows. Visitors, who have no account, can reach nothing here
-- directly: they act through the two functions at the end, and only with the secret from their link.

create table public.doors (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default auth.uid() references auth."user"(id) on delete cascade,
  name       text not null check (length(name) between 1 and 80),
  start_note text not null default '' check (length(start_note) <= 200),
  door_note  text not null default '' check (length(door_note) <= 200),
  created_at timestamptz not null default now()
);

create table public.steps (
  id         uuid primary key default gen_random_uuid(),
  door_id    uuid not null references public.doors(id) on delete cascade,
  owner_id   text not null default auth.uid(),
  pos        int  not null check (pos between 0 and 30),
  turn       text not null check (turn in ('left','right','ahead','up','down','in','stop')),
  words      text not null default '' check (length(words) <= 140),
  photo      text not null check (photo like 'data:image/jpeg;base64,%' and length(photo) <= 900000),
  changed_at timestamptz not null default now()
);

-- The link's secret itself is never stored, only its hash.
create table public.passes (
  id          uuid primary key default gen_random_uuid(),
  door_id     uuid not null references public.doors(id) on delete cascade,
  owner_id    text not null default auth.uid(),
  secret_hash text not null unique check (secret_hash ~ '^[0-9a-f]{64}$'),
  label       text not null default '' check (length(label) <= 60),
  expires_at  timestamptz not null,
  max_visits  int check (max_visits between 1 and 100),
  closed      boolean not null default false,
  created_at  timestamptz not null default now()
);

create table public.visits (
  id         uuid primary key default gen_random_uuid(),
  pass_id    uuid not null references public.passes(id) on delete cascade,
  door_id    uuid not null references public.doors(id) on delete cascade,
  owner_id   text not null,
  key_hash   text not null unique,
  lang       text not null default 'en' check (length(lang) <= 5),
  step_no    int  not null default 0,
  state      text not null default 'walking' check (state in ('walking','stuck','arrived')),
  started_at timestamptz not null default now(),
  last_at    timestamptz not null default now()
);

create table public.marks (
  id       bigint generated always as identity primary key,
  visit_id uuid not null references public.visits(id) on delete cascade,
  step_id  uuid not null references public.steps(id) on delete cascade,
  owner_id text not null,
  kind     text not null check (kind in ('seen','stuck','different','back')),
  ms       int  not null check (ms between 0 and 86400000),
  at       timestamptz not null default now()
);

create index doors_owner_idx  on public.doors  (owner_id);
create index steps_door_idx   on public.steps  (door_id, pos);
create index passes_door_idx  on public.passes (door_id);
create index visits_door_idx  on public.visits (door_id, started_at desc);
create index visits_pass_idx  on public.visits (pass_id);
create index marks_step_idx   on public.marks  (step_id);
create index marks_visit_idx  on public.marks  (visit_id);

alter table public.doors  enable row level security;
alter table public.steps  enable row level security;
alter table public.passes enable row level security;
alter table public.visits enable row level security;
alter table public.marks  enable row level security;

create policy doors_select on public.doors for select to authenticated using ((select auth.uid()) = owner_id);
create policy doors_insert on public.doors for insert to authenticated with check ((select auth.uid()) = owner_id);
create policy doors_update on public.doors for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy doors_delete on public.doors for delete to authenticated using ((select auth.uid()) = owner_id);

-- A step or a pass must hang on a door of the same owner, not just carry their id.
create policy steps_select on public.steps for select to authenticated using ((select auth.uid()) = owner_id);
create policy steps_insert on public.steps for insert to authenticated with check ((select auth.uid()) = owner_id and exists (select 1 from public.doors d where d.id = door_id and d.owner_id = (select auth.uid())));
create policy steps_update on public.steps for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id and exists (select 1 from public.doors d where d.id = door_id and d.owner_id = (select auth.uid())));
create policy steps_delete on public.steps for delete to authenticated using ((select auth.uid()) = owner_id);

create policy passes_select on public.passes for select to authenticated using ((select auth.uid()) = owner_id);
create policy passes_insert on public.passes for insert to authenticated with check ((select auth.uid()) = owner_id and exists (select 1 from public.doors d where d.id = door_id and d.owner_id = (select auth.uid())));
create policy passes_update on public.passes for update to authenticated using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);

create policy visits_select on public.visits for select to authenticated using ((select auth.uid()) = owner_id);
create policy marks_select  on public.marks  for select to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.doors, public.steps to authenticated;
grant select, insert on public.passes to authenticated;
grant update (closed) on public.passes to authenticated;
grant select on public.visits, public.marks to authenticated;

-- A visitor opens a link: check it, start a visit, hand over the steps and nothing else.
create function public.open_walk(secret text, visitor_key text, visitor_lang text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.passes; d public.doors; v public.visits; k text := encode(sha256(convert_to(visitor_key, 'UTF8')), 'hex');
begin
  if length(secret) > 100 or length(visitor_key) not between 20 and 100 then return jsonb_build_object('problem', 'unknown'); end if;
  select * into p from public.passes where secret_hash = encode(sha256(convert_to(secret, 'UTF8')), 'hex') for update;
  if not found then return jsonb_build_object('problem', 'unknown'); end if;
  if p.closed or p.expires_at < now() then return jsonb_build_object('problem', 'ended'); end if;
  select * into v from public.visits where key_hash = k and pass_id = p.id;       -- a reload continues the same visit
  if not found then
    if p.max_visits is not null and (select count(*) from public.visits where pass_id = p.id) >= p.max_visits then return jsonb_build_object('problem', 'full'); end if;
    insert into public.visits (pass_id, door_id, owner_id, key_hash, lang) values (p.id, p.door_id, p.owner_id, k, left(visitor_lang, 5)) returning * into v;
  end if;
  select * into d from public.doors where id = p.door_id;
  return jsonb_build_object('startNote', d.start_note, 'doorNote', d.door_note, 'stepNo', v.step_no,
    'steps', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'turn', s.turn, 'words', s.words, 'photo', s.photo, 'changedAt', s.changed_at) order by s.pos), '[]') from public.steps s where s.door_id = p.door_id));
end $$;

-- A visitor presses a button: note it, and move their place in the walk.
create function public.mark_walk(visitor_key text, step uuid, what text, took_ms int, at_step int) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.visits; total int;
begin
  select v2.* into v from public.visits v2 join public.passes p on p.id = v2.pass_id
    where v2.key_hash = encode(sha256(convert_to(visitor_key, 'UTF8')), 'hex') and not p.closed and p.expires_at > now() - interval '2 hours';
  if not found or what not in ('seen','stuck','different','back') then return; end if;
  if not exists (select 1 from public.steps s where s.id = step and s.door_id = v.door_id) then return; end if;
  if (select count(*) from public.marks m where m.visit_id = v.id) >= 200 then return; end if;   -- one visit can't fill the table
  select count(*) into total from public.steps s where s.door_id = v.door_id;
  insert into public.marks (visit_id, step_id, owner_id, kind, ms) values (v.id, step, v.owner_id, what, greatest(0, least(took_ms, 86400000)));
  update public.visits set last_at = now(), step_no = greatest(0, least(at_step, total)),
    state = case when at_step >= total then 'arrived' when what in ('stuck','different') then 'stuck' else 'walking' end where id = v.id;
end $$;

revoke execute on function public.open_walk(text, text, text) from public;
revoke execute on function public.mark_walk(text, uuid, text, int, int) from public;
grant execute on function public.open_walk(text, text, text) to anon, authenticated;
grant execute on function public.mark_walk(text, uuid, text, int, int) to anon, authenticated;
