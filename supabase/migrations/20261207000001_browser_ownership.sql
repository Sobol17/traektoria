alter table public.trajectory_workspaces
  add column owner_id text check (owner_id ~ '^[0-9a-f]{64}$');

create index trajectory_workspaces_owner_id_idx
  on public.trajectory_workspaces (owner_id, updated_at desc);

create function public.check_trajectory_capacity() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  growth integer := octet_length(new.source_gzip) + pg_column_size(new.snapshot) + 512;
  used bigint;
begin
  if tg_op = 'UPDATE' then
    growth := growth - (octet_length(old.source_gzip) + pg_column_size(old.snapshot) + 512);
  end if;
  if growth <= 0 then return new; end if;

  perform pg_advisory_xact_lock(18086549);
  if tg_op = 'INSERT' and exists (select 1 from public.trajectory_workspaces where id = new.id) then
    return new;
  end if;
  select coalesce(sum(octet_length(source_gzip) + pg_column_size(snapshot) + 512), 0)
    into used from public.trajectory_workspaces;
  if used + growth > 350000000 then
    raise sqlstate 'PT507' using message = 'Trajectory storage capacity exceeded';
  end if;
  return new;
end;
$$;

revoke all on function public.check_trajectory_capacity() from public, anon, authenticated;
grant execute on function public.check_trajectory_capacity() to service_role;

create trigger trajectory_check_capacity
before insert or update of snapshot on public.trajectory_workspaces
for each row execute function public.check_trajectory_capacity();

notify pgrst, 'reload schema';
