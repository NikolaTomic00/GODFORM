begin;
alter table public.tracker_settings add column exercises jsonb not null default '[]'::jsonb check (jsonb_typeof(exercises) = 'array');

create or replace function public.load_tracker() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'exercises', a.exercises, 'revision', a.revision, 'muted', a.muted, 'draft', a.draft,
    'templates', coalesce((select jsonb_agg(data order by sort_order) from public.workout_templates where user_id = a.user_id), '[]'),
    'goals', coalesce((select jsonb_agg(data order by id) from public.strength_goals where user_id = a.user_id), '[]'),
    'history', coalesce((select jsonb_agg(data order by completed_at desc, id desc) from public.workouts where user_id = a.user_id), '[]')
  ) from public.tracker_settings a where a.user_id = auth.uid();
$$;

-- One transaction per change, including finishing a draft and updating its template.
create or replace function public.save_tracker(expected_revision bigint, request_id text, changes jsonb)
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
    exercises = case when changes ? 'exercises' then changes->'exercises' else exercises end,
    updated_at = now(), muted = coalesce((changes->>'muted')::boolean, muted),
    draft = case when changes ? 'draft' then nullif(changes->'draft', 'null'::jsonb) else draft end
    where user_id = uid;
  return current_row.revision + 1;
end $$;

revoke execute on function public.load_tracker(), public.save_tracker(bigint,text,jsonb) from public, anon;
grant execute on function public.load_tracker(), public.save_tracker(bigint,text,jsonb) to authenticated;
commit;
