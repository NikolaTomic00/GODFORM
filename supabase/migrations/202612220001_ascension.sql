begin;

create table public.tracker_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 0,
  last_request text,
  muted boolean not null default false,
  draft jsonb check (jsonb_typeof(draft) = 'object'),
  updated_at timestamptz not null default now()
);

create table public.workout_templates (
  user_id uuid references public.tracker_settings on delete cascade,
  id text,
  sort_order integer not null,
  data jsonb not null check (jsonb_typeof(data->'exercises') = 'array'),
  primary key (user_id, id)
);

create table public.strength_goals (
  user_id uuid references public.tracker_settings on delete cascade,
  id text,
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  primary key (user_id, id)
);

create table public.workouts (
  user_id uuid references public.tracker_settings on delete cascade,
  id text,
  completed_at timestamptz not null,
  data jsonb not null check (data ? 'exerciseData' and jsonb_typeof(data->'exerciseData') = 'array'),
  primary key (user_id, id)
);
create index workouts_by_date on public.workouts(user_id, completed_at desc);

do $$
declare t text;
begin
  foreach t in array array['tracker_settings','workout_templates','strength_goals','workouts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy own_data on public.%I for all to authenticated
      using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
grant delete on public.workout_templates, public.strength_goals to authenticated;

-- Query individual sets without duplicating the workout or its previous results.
create view public.workout_sets with (security_invoker = true) as
with sets as (
  select w.user_id, w.id as workout_id, w.completed_at, e->>'name' as exercise,
    (s->>'position')::int as position, s->>'type' as set_type,
    replace(s->>'kg', ',', '.')::numeric as kg, (s->>'reps')::numeric as reps,
    (s->>'rir')::int as rir, (s->>'claimed')::boolean as claimed
  from public.workouts w
  cross join lateral jsonb_array_elements(w.data->'exerciseData') e
  cross join lateral jsonb_array_elements(e->'sets') s
)
select *, lag(kg) over lift as previous_kg, lag(reps) over lift as previous_reps,
  lag(rir) over lift as previous_rir
from sets
window lift as (partition by user_id, lower(trim(exercise)), position order by completed_at, workout_id);
revoke all on public.workout_sets from public, anon, authenticated;
grant select on public.workout_sets to authenticated;

create function public.load_tracker() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'revision', a.revision, 'muted', a.muted, 'draft', a.draft,
    'templates', coalesce((select jsonb_agg(data order by sort_order) from public.workout_templates where user_id = a.user_id), '[]'),
    'goals', coalesce((select jsonb_agg(data order by id) from public.strength_goals where user_id = a.user_id), '[]'),
    'history', coalesce((select jsonb_agg(data order by completed_at desc, id desc) from public.workouts where user_id = a.user_id), '[]')
  ) from public.tracker_settings a where a.user_id = auth.uid();
$$;

-- One transaction per change, including finishing a draft and updating its template.
create function public.save_tracker(expected_revision bigint, request_id text, changes jsonb)
returns bigint language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  current_row public.tracker_settings;
begin
  if uid is null or request_id is null then raise exception 'Sign in required'; end if;
  if expected_revision = 0 then
    insert into public.tracker_settings(user_id) values (uid) on conflict do nothing;
  end if;
  select * into current_row from public.tracker_settings where user_id = uid for update;
  if current_row.last_request = request_id then return current_row.revision; end if;
  if not found or current_row.revision is distinct from expected_revision then
    raise exception 'tracker_conflict';
  end if;

  if changes ? 'templates' then
    delete from public.workout_templates where user_id = uid;
    insert into public.workout_templates(user_id, id, sort_order, data)
      select uid, value->>'id', ordinality, value
      from jsonb_array_elements(changes->'templates') with ordinality;
  end if;
  if changes ? 'goals' then
    delete from public.strength_goals where user_id = uid;
    insert into public.strength_goals(user_id, id, data)
      select uid, value->>'id', value from jsonb_array_elements(changes->'goals');
  end if;
  insert into public.workouts(user_id, id, completed_at, data)
    select uid, value->>'id', (value->>'completedAt')::timestamptz, value
    from jsonb_array_elements(changes->'history')
    on conflict (user_id, id) do update set data = excluded.data, completed_at = excluded.completed_at;

  update public.tracker_settings set revision = revision + 1, last_request = request_id,
    updated_at = now(), muted = coalesce((changes->>'muted')::boolean, muted),
    draft = case when changes ? 'draft' then nullif(changes->'draft', 'null'::jsonb) else draft end
    where user_id = uid;
  return current_row.revision + 1;
end $$;

revoke execute on function public.load_tracker(), public.save_tracker(bigint,text,jsonb) from public, anon;
grant execute on function public.load_tracker(), public.save_tracker(bigint,text,jsonb) to authenticated;
commit;
