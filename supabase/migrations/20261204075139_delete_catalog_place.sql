-- 관리자가 등록된 장소를 완전히 삭제합니다. (초안 + 사용자 화면에 공개된 사본)
-- 여행의 일정·후보에는 장소 정보가 복사돼 있어 그대로 남습니다. (최신 장소 정보 연결만 끊김)
-- 회원이 '저장한 장소'로 담아 둔 기록은 외래키(on delete cascade)로 함께 지워집니다.
create or replace function public.delete_catalog_place(place_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
    if not exists (select from public.member_roles where user_id = auth.uid() and role = 'admin') then
        raise exception 'catalog_admin_required';
    end if;
    delete from public.catalog_places p where p.id = place_id;
    delete from public.catalog_place_drafts d where d.id = place_id;
    if not found then raise exception 'catalog_place_missing'; end if;
end;
$$;
revoke all on function public.delete_catalog_place(uuid) from public, anon, authenticated;
grant execute on function public.delete_catalog_place(uuid) to authenticated;;
