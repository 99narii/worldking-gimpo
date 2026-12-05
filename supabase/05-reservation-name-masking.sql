-- 기존 프로젝트의 공개 달력 이름을 마지막 글자만 마스킹하도록 변경합니다.
create or replace function public.get_reservation_calendar(p_from date,p_to date)
returns table(id uuid,visit_date date,visit_time time,display_name text,children integer,adults integer,reservation_type text)
language plpgsql stable security definer set search_path='' as $$
begin
  if p_from is null or p_to is null or p_to<p_from or p_to-p_from>62 then raise exception 'maximum 63-day calendar range' using errcode='22023'; end if;
  return query select r.id,r.visit_date,r.visit_time,left(trim(r.visitor_name),greatest(length(trim(r.visitor_name))-1,0))||'*',r.children,r.adults,r.reservation_type
  from public.reservations r where r.visit_date between p_from and p_to and r.status in ('confirmed','completed') order by r.visit_date,r.visit_time,r.created_at;
end; $$;
revoke all on function public.get_reservation_calendar(date,date) from public,anon,authenticated;
grant execute on function public.get_reservation_calendar(date,date) to anon,authenticated,service_role;
