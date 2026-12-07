create table public.trajectory_workspaces (
  id uuid primary key,
  file_name text not null,
  column_count integer not null check (column_count >= 2),
  source_gzip bytea not null check (octet_length(source_gzip) between 1 and 3900000),
  snapshot jsonb not null,
  revision integer not null default 1 check (revision >= 1),
  share_token text not null unique,
  updated_at timestamptz not null default now()
);

alter table public.trajectory_workspaces enable row level security;
revoke all on table public.trajectory_workspaces from public, anon, authenticated;
grant select, insert, update on table public.trajectory_workspaces to service_role;
