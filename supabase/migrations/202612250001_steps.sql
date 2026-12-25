begin;
create table public.step_devices (
  owner uuid primary key references auth.users on delete cascade,
  digest bytea unique not null,
  zone text not null,
  last_sync timestamptz
);
create table public.step_samples (
  owner uuid references auth.users on delete cascade,
  day date not null,
  minute text not null,
  total integer not null check (total between 0 and 999999),
  primary key (owner, day, minute)
);
alter table public.step_devices enable row level security;
alter table public.step_samples enable row level security;
revoke all on public.step_devices, public.step_samples from public, anon, authenticated;

create function public.set_step_device(zone_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  secret uuid := gen_random_uuid();
begin
  if zone_name is null then
    delete from public.step_devices where owner = auth.uid();
    return null;
  end if;
  perform now() at time zone zone_name;
  insert into public.step_devices(owner, digest, zone)
    values (auth.uid(), sha256(uuid_send(secret)), zone_name)
    on conflict (owner) do update set digest = excluded.digest, zone = excluded.zone, last_sync = null;
  return secret;
end;
$$;

create function public.send_steps(token uuid, steps integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  account uuid;
  local_time timestamp;
begin
  update public.step_devices set last_sync = clock_timestamp()
    where digest = sha256(uuid_send(token))
    returning owner, last_sync at time zone zone into account, local_time;
  if not found then raise exception 'Invalid step token'; end if;
  insert into public.step_samples(owner, day, minute, total)
    values (account, local_time::date, to_char(local_time,'HH24:MI'), steps)
    on conflict (owner, day, minute) do update set total = excluded.total;
end;
$$;

create function public.read_steps(selected_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'paired', exists(select from public.step_devices where owner = auth.uid()),
    'synced', (select last_sync from public.step_devices where owner = auth.uid()),
    'logs', (select jsonb_object_agg(minute,total) from public.step_samples
             where owner = auth.uid() and day = selected_day)
  );
$$;
revoke all on function public.set_step_device(text), public.read_steps(date), public.send_steps(uuid,integer)
  from public, anon, authenticated;
grant execute on function public.set_step_device(text), public.read_steps(date) to authenticated;
grant execute on function public.send_steps(uuid,integer) to anon;
commit;
