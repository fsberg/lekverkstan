-- v18: radera mitt konto (GDPR). Den inloggade kan bara radera sig själv.
-- Grupper man äger går vidare till den som varit med längst (samma som Lämna gruppen),
-- allt annat eget försvinner via on delete cascade. Andras matcher där man loggade står kvar
-- (logged_by blir null), och använda inbjudningskoder får used_by = null.

create or replace function public.lv_delete_me() returns void
language plpgsql security definer set search_path = '' as $fn$
declare me uuid := auth.uid(); g uuid;
begin
  if me is null then raise exception 'Inte inloggad'; end if;
  for g in select group_id from public.lv_group_members where user_id = me loop
    perform public.lv_group_leave(g);
  end loop;
  delete from auth.users where id = me;
end $fn$;

revoke all on function public.lv_delete_me() from public, anon;
grant execute on function public.lv_delete_me() to authenticated;
