-- Every access rule filters on owner_id, so each table needs an index that starts with it.
-- doors has one already. Found by checking the schema against the AWS Amplify skill's Postgres checklist.
create index steps_owner_idx  on public.steps  (owner_id);
create index passes_owner_idx on public.passes (owner_id);
create index visits_owner_idx on public.visits (owner_id);
create index marks_owner_idx  on public.marks  (owner_id);
