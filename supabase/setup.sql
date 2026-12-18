-- Run in the SQL Editor of a dedicated demo project. Safe to run again.
begin;
create table if not exists public.c2_state (
 id integer primary key check(id=1),
 revision bigint not null default 0,
 payload jsonb
);
alter table public.c2_state enable row level security;
revoke all on public.c2_state from public, anon, authenticated;
grant select, update on public.c2_state to service_role;
insert into public.c2_state(id) values (1) on conflict do nothing;

-- The public channel carries only a revision number, never the private payload.
create table if not exists public.c2_signal (
 id integer primary key check(id=1), revision bigint not null default 0
);
alter table public.c2_signal enable row level security;
revoke all on public.c2_signal from public, anon, authenticated;
grant select on public.c2_signal to anon, authenticated;
drop policy if exists c2_read_signal on public.c2_signal;
create policy c2_read_signal on public.c2_signal for select to anon, authenticated using(true);
insert into public.c2_signal(id) values (1) on conflict do nothing;
create or replace function public.c2_publish() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.payload #>> '{ledger,data,version}' is distinct from old.payload #>> '{ledger,data,version}' then
 update public.c2_signal set revision=new.revision where id=1;
 end if;
 return new;
end; $$;
revoke execute on function public.c2_publish() from public,anon,authenticated;
drop trigger if exists c2_changed on public.c2_state;
create trigger c2_changed after update on public.c2_state for each row execute function public.c2_publish();
do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='c2_signal') then
 alter publication supabase_realtime add table public.c2_signal;
 end if;
end $$;
commit;
