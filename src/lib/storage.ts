// localStorage 키와 안전한 읽기/쓰기 도우미.
// 사파리 사생활 보호 모드 등에서는 localStorage 접근 자체가 예외를 던질 수 있어 모두 try/catch 로 감쌉니다.
// 저장에 실패한 값은 메모리에 임시 보관해, 적어도 현재 페이지에서는 앱이 계속 동작하게 합니다.

/** 키 앞에 붙는 공통 이름 */
const PREFIX = 'trip-tracker:';
let memberId: string | undefined;
let memberStorageRequired = false;

export function requireMemberTripStorage() { memberStorageRequired = true; }

export const tripMemberId = () => memberId;
export function setTripMemberId(id: string) { memberId = id; }

/**
 * 여행 데이터 키는 회원별로 나눠 저장합니다. (같은 기기에서 다른 계정의 여행이 섞이지 않도록)
 * 앱 실행 중(requireMemberTripStorage)이거나 로그인한 회원이 있으면 member:<id|guest>: 아래에, 그 밖(테스트 등)에는 공용 키를 씁니다.
 * 회원이 바뀔 수 있으므로 키는 쓸 때마다 함수로 만듭니다.
 */
function memberKey(name: string): string {
    return memberStorageRequired || memberId ? `${PREFIX}member:${memberId ?? 'guest'}:${name}` : PREFIX + name;
}

/** 여행 ID 목록(첫 화면 표시 순서) */
export const tripIndexKey = () => memberKey('trips');
/** 여행 1개의 데이터. 다른 탭의 변경 감지(storage 이벤트)에도 이 키를 씁니다. */
export const tripKey = (id: string) => memberKey(`trip:${id}`);
/** 여행별 내 권한 (owner / editor / viewer) */
export const tripRoleKey = (id: string) => memberKey(`trip-role:${id}`);
/** 여행별 마지막으로 본 날짜 ID */
export const lastDayKey = (id: string) => memberKey(`last-day:${id}`);
export const lastPlaceScheduleTripKey = () => memberKey('last-place-schedule-trip');
/** 여행별 Supabase 동기화 상태 (마지막으로 맞춘 revision, 아직 올리지 않은 변경 여부) */
export const syncKey = (id: string) => memberKey(`sync:${id}`);
/** 오프라인 중에 삭제해 아직 Supabase 에 반영하지 못한 여행 ID 목록 */
export const pendingDeletesKey = () => memberKey('pending-deletes');

/** localStorage 에 쓰지 못한 값의 임시 보관소 (페이지를 닫으면 사라짐) */
const memory = new Map<string, string>();

/** 값을 읽습니다. 메모리 임시값이 있으면 그것을 우선합니다. 없거나 접근이 막혀 있으면 null */
export function readItem(key: string): string | null {
    if (memory.has(key)) return memory.get(key)!;
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

/** 값을 씁니다. localStorage 저장 성공 여부를 반환합니다. (실패해도 메모리에는 보관) */
export function writeItem(key: string, value: string): boolean {
    try {
        localStorage.setItem(key, value);
        memory.delete(key);
        return true;
    } catch {
        // 용량 초과·접근 차단: 현재 페이지에서는 이어서 쓸 수 있게 메모리에 둡니다.
        memory.set(key, value);
        return false;
    }
}

/** 값을 지웁니다. 실패해도 무시합니다. */
export function removeItem(key: string): void {
    memory.delete(key);
    try {
        localStorage.removeItem(key);
    } catch {
        /* 접근 불가 환경에서는 지울 것도 없으므로 무시 */
    }
}
