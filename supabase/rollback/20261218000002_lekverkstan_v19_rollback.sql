-- Ångrar v19: tillbaka till att alltid kräva kod
create or replace function public.lv_require_invite() returns trigger language plpgsql security definer set search_path = '' as $fn$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  c text := upper(trim(coalesce(meta ->> 'invite', '')));
  g uuid;
begin
  update public.lv_invites set used_by = new.id, used_at = now()
   where code = c and used_by is null and used_at is null;
  if found then
    new.raw_user_meta_data := meta - 'invite' - 'lv_group';
    return new;
  end if;
  select id into g from public.lv_groups where code = c and signup;
  if g is null or (select count(*) from public.lv_group_members where group_id = g) >= 50 then
    raise exception 'Ogiltig eller redan använd inbjudningskod';
  end if;
  -- kontot finns inte än; medlemskapet läggs in av lv_signup_group efter insert
  new.raw_user_meta_data := (meta - 'invite') || jsonb_build_object('lv_group', g::text);
  return new;
end $fn$;
drop function if exists public.lv_signup_info();
drop table if exists public.lv_config;
