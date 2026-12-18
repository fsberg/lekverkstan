-- v19: öppen registrering med spärrar.
-- lv_config styr: open (får man skapa konto utan kod), daily_cap (max nya konton utan kod per dygn).
-- Börjar STÄNGD (open = false) – samma som i dag tills man kör:
--   update public.lv_config set value = 'true' where key = 'open';
-- Nödstopp: update public.lv_config set value = 'false' where key = 'open';

create table if not exists public.lv_config (
  key text primary key,
  value jsonb not null
);
alter table public.lv_config enable row level security;   -- inga policyer: bara funktionerna nedan läser
insert into public.lv_config (key, value) values ('open', 'false'), ('daily_cap', '50')
on conflict (key) do nothing;

-- vad inloggningsrutan behöver veta innan man skapar konto
create or replace function public.lv_signup_info() returns jsonb
language sql stable security definer set search_path = '' as $fn$
  select jsonb_build_object(
    'open', coalesce((select value = 'true'::jsonb from public.lv_config where key = 'open'), false),
    'full', (select count(*) from auth.users where created_at > now() - interval '1 day')
            >= coalesce((select (value #>> '{}')::int from public.lv_config where key = 'daily_cap'), 50)
  );
$fn$;
revoke all on function public.lv_signup_info() from public;
grant execute on function public.lv_signup_info() to anon, authenticated;

-- kod (engångskod eller gruppkod) fungerar som förut och räknas inte mot taket.
-- Utan kod: bara om registreringen är öppen och dygnets tak inte är nått. Gäller även Google/Discord.
create or replace function public.lv_require_invite() returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  c text := upper(trim(coalesce(meta ->> 'invite', '')));
  g uuid;
  info jsonb;
begin
  if c <> '' then
    update public.lv_invites set used_by = new.id, used_at = now()
     where code = c and used_by is null and used_at is null;
    if found then
      new.raw_user_meta_data := meta - 'invite' - 'lv_group';
      return new;
    end if;
    select id into g from public.lv_groups where code = c and signup;
    if g is not null and (select count(*) from public.lv_group_members where group_id = g) < 50 then
      -- kontot finns inte än; medlemskapet läggs in av lv_signup_group efter insert
      new.raw_user_meta_data := (meta - 'invite') || jsonb_build_object('lv_group', g::text);
      return new;
    end if;
    if not coalesce((select value = 'true'::jsonb from public.lv_config where key = 'open'), false) then
      raise exception 'Ogiltig eller redan använd inbjudningskod';
    end if;
  end if;
  info := public.lv_signup_info();
  if not (info ->> 'open')::boolean then raise exception 'Registreringen kräver en inbjudningskod'; end if;
  if (info ->> 'full')::boolean then raise exception 'Registreringen är full för i dag'; end if;
  new.raw_user_meta_data := meta - 'invite' - 'lv_group';
  return new;
end $fn$;
