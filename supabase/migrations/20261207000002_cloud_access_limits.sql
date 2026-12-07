alter table public.trajectory_workspaces
  alter column owner_id set not null,
  drop constraint trajectory_workspaces_column_count_check,
  add constraint trajectory_workspaces_column_count_check check (column_count >= 1);

grant delete on table public.trajectory_workspaces to service_role;

create or replace function public.check_trajectory_capacity() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  growth integer := octet_length(new.source_gzip) + pg_column_size(new.snapshot) + 512;
  used bigint;
  owner_used bigint;
begin
  if tg_op = 'UPDATE' then
    growth := growth - (octet_length(old.source_gzip) + pg_column_size(old.snapshot) + 512);
  end if;
  if growth <= 0 then return new; end if;

  perform pg_advisory_xact_lock(18086549);
  if tg_op = 'INSERT' and exists (select 1 from public.trajectory_workspaces where id = new.id) then
    return new;
  end if;

  select coalesce(sum(octet_length(source_gzip) + pg_column_size(snapshot) + 512), 0),
    coalesce(sum(octet_length(source_gzip) + pg_column_size(snapshot) + 512)
      filter (where owner_id = new.owner_id), 0)
    into used, owner_used from public.trajectory_workspaces;
  if owner_used + growth > 100000000 then
    raise sqlstate 'PT429' using message = 'Trajectory browser capacity exceeded';
  end if;
  if used + growth > 350000000 then
    raise sqlstate 'PT507' using message = 'Trajectory storage capacity exceeded';
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
