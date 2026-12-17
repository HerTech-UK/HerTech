-- Optional per-account coaching pilot. Apply after the main HerTech schema.
-- Each member has one counter. No questions, answers, adverts or CV text are stored here.
begin;
create table if not exists public.career_coach_usage (
  member_id uuid primary key references public.profiles(id) on delete cascade,
  used_on date not null,
  requests integer not null check (requests between 1 and 6)
);
alter table public.career_coach_usage enable row level security;
revoke all on public.career_coach_usage from public, anon, authenticated;
grant select, insert, update on public.career_coach_usage to service_role;

-- The caller obtains the member id from a verified JWT, never from the request payload.
-- The conflict branch locks and increments the same row even across different function workers.
create or replace function public.take_career_coach_request(p_member uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  stamp date := (statement_timestamp() at time zone 'UTC')::date;
begin
  if not exists(select 1 from public.profiles p where p.id=p_member and p.is_banned is not true) then
    return false;
  end if;
  insert into public.career_coach_usage as counts (member_id,used_on,requests)
    values(p_member,stamp,1)
    on conflict(member_id) do update
    set used_on=excluded.used_on,
        requests=case when counts.used_on<excluded.used_on then 1 else counts.requests+1 end
    where counts.used_on<excluded.used_on
       or (counts.used_on=excluded.used_on and counts.requests<6);
  return found;
end;
$$;
revoke all on function public.take_career_coach_request(uuid) from public, anon, authenticated;
grant execute on function public.take_career_coach_request(uuid) to service_role;
commit;
