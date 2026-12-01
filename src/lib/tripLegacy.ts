import seed from '../data/seed.json';
import type { CandidateCategory } from '../types';
import { LEGACY_CURRENCY } from './currency';
import { parseISODate, splitTimeText } from './datetime';
import { isRecord as isObject } from './tripPayload';

/** 기존 가고시마 여행의 로컬·클라우드 저장 ID를 유지합니다. */
export const LEGACY_TRIP_ID = 'kagoshima-2026';

// ───────────────────────── 버전 변환 ─────────────────────────

/** version 1 앱에서 3일차(id 3)에만 하드코딩되어 있던 비용 안내 문구 */
const V1_DAY3_COST_NOTE = '페리 차3~4m 기준·차4~5m은 왕복 ¥1,300 추가';
/** version 1 앱에서 센간엔(id 'sengan')이 있는 날에 하드코딩으로 더하던 주차비 */
const V1_SENGAN_PARKING = 500;

/**
 * version 1 데이터를 version 2 형식으로 바꿉니다.
 * v1 앱의 하드코딩 동작을 그대로 데이터 필드로 옮겨서 화면 결과가 달라지지 않게 합니다.
 *  - 날짜 id 숫자 → 'day-숫자' 문자열
 *  - 3일차 → tight(빠듯함 강조) + costNote(페리 안내)
 *  - 'sengan' 장소 → extraAmount 500
 */
export function migrateV1(value: Record<string, unknown>): Record<string, unknown> {
    if (!Array.isArray(value.days)) throw new Error('이 앱의 여행 일정 백업 파일이 아닙니다.');
    const days = value.days.map((day: unknown, index: number) => {
        if (!isObject(day)) throw new Error('날짜 형식이 올바르지 않습니다.');
        // v1 은 id 가 1,2,3,4 순번이었습니다. 숫자가 아니면 위치로 대신합니다.
        const n = typeof day.id === 'number' ? day.id : index + 1;
        const stops = Array.isArray(day.stops)
            ? day.stops.map((stop: unknown) => (isObject(stop) ? { ...stop, extraAmount: stop.id === 'sengan' ? V1_SENGAN_PARKING : 0 } : stop))
            : day.stops;
        return { ...day, id: `day-${n}`, tight: n === 3, costNote: n === 3 ? V1_DAY3_COST_NOTE : '', stops };
    });
    // restaurantGroups 등 v1 시드에만 있던 부가 키는 validateTrip 단계에서 자연히 제거됩니다.
    return { ...value, version: 2, days };
}

/** 예시 여행(seed)에 들어 있는 맛집 정보: 검색어 → 좌표·종류. 예전 데이터 변환 때 좌표를 채우는 데 씁니다. */
type KnownFood = { lat: number | null; lng: number | null; category: CandidateCategory };
let knownFoods: Map<string, KnownFood> | null = null;
function knownFood(query: string): KnownFood | undefined {
    // 처음 필요할 때 한 번만 seed.json 을 훑어 표를 만듭니다. (seed 는 version 3 형식)
    if (!knownFoods) {
        knownFoods = new Map();
        for (const day of (seed as { days: { foods: (KnownFood & { query: string })[] }[] }).days) {
            for (const food of day.foods) knownFoods.set(food.query, { lat: food.lat, lng: food.lng, category: food.category });
        }
    }
    return knownFoods.get(query);
}

/** 예시 데이터에 없는 맛집은 이름·메뉴·설명으로 카페 여부를 추측합니다. */
export function guessCategory(food: { name?: unknown; kind?: unknown; menu?: unknown }): CandidateCategory {
    const text = [food.name, food.kind, food.menu].filter(item => typeof item === 'string').join(' ');
    return /카페|커피|coffee|cafe|디저트|빙수|茶寮|喫茶|珈琲/i.test(text) ? 'cafe' : 'restaurant';
}

/** 날짜·시각 문자열에서 연도(4자리)를 찾습니다. */
const yearOf = (value: unknown) => (typeof value === 'string' && /^(\d{4})-/.test(value) ? Number(value.slice(0, 4)) : null);

/**
 * version 2 데이터를 version 3 형식으로 바꿉니다.
 *  - 여행 ID: 예전 클라우드 키와 같은 LEGACY_TRIP_ID
 *  - 소개 문구: 예전 화면에 고정돼 있던 문구를 그대로 데이터로 옮김
 *  - 날짜 "10.31" + 요일 "화 · 공휴일" → ISO 날짜 + dateNote("공휴일").
 *    연도는 정보 확인일(checkedAt) → 저장 시각(updatedAt) → 올해 순으로 정하고, 월이 줄어들면 다음 해로 넘깁니다.
 *  - 장소의 time 문구 → start/end/timeNote
 *  - 장소마다 들어 있던 food → 그날의 foods 목록 (같은 검색어는 한 번만), 좌표·종류는 예시 데이터에서 찾아 채움
 */
export function migrateV2(value: Record<string, unknown>): Record<string, unknown> {
    if (!Array.isArray(value.days)) throw new Error('이 앱의 여행 일정 백업 파일이 아닙니다.');
    let year = yearOf(value.checkedAt) ?? yearOf(value.updatedAt) ?? new Date().getFullYear();
    let previousMonth = 0;
    const text = (item: unknown) => (typeof item === 'string' ? item : '');

    const days = value.days.map((day: unknown) => {
        if (!isObject(day)) throw new Error('날짜 형식이 올바르지 않습니다.');
        const { weekday, stops: rawStops, ...rest } = day;

        // ── 날짜 ──
        let date = '';
        // "화 · 공휴일" 에서 요일 뒤의 부가 설명만 메모로 남깁니다. (요일은 날짜로 자동 계산)
        let dateNote = text(weekday).split('·').slice(1).join('·').trim();
        const match = /^(\d{1,2})[./-](\d{1,2})$/.exec(text(day.date).trim());
        if (match) {
            const month = Number(match[1]);
            if (previousMonth && month < previousMonth) year += 1; // 12월 → 1월처럼 해가 바뀌는 여행
            previousMonth = month;
            const iso = `${year}-${String(month).padStart(2, '0')}-${match[2].padStart(2, '0')}`;
            if (parseISODate(iso)) date = iso;
        }
        // 날짜로 읽지 못한 경우 원래 문구를 메모에 그대로 보존합니다.
        if (!date) dateNote = [text(day.date), text(weekday)].filter(Boolean).join(' ').trim().slice(0, 100);

        // ── 장소·맛집 ──
        const foods: Record<string, unknown>[] = [];
        const seen = new Set<string>();
        const stops = Array.isArray(rawStops)
            ? rawStops.map((stop: unknown) => {
                  if (!isObject(stop)) return stop; // 형식 오류는 validateTrip 에서 걸러집니다.
                  const { time, food, ...stopRest } = stop;
                  for (const item of Array.isArray(food) ? food : []) {
                      if (!isObject(item) || typeof item.query !== 'string' || seen.has(item.query)) continue;
                      seen.add(item.query);
                      const known = knownFood(item.query);
                      foods.push({
                          ...item,
                          id: `${text(day.id)}-food-${foods.length + 1}`,
                          category: known?.category ?? guessCategory(item),
                          lat: known?.lat ?? null,
                          lng: known?.lng ?? null,
                      });
                  }
                  const { start, end, note } = splitTimeText(text(time));
                  return { ...stopRest, start, end, timeNote: note };
              })
            : rawStops;
        return { ...rest, date, dateNote, stops, foods };
    });

    return {
        ...value,
        version: 3,
        id: LEGACY_TRIP_ID,
        // 예전 화면에 하드코딩돼 있던 소개 문구 (이제 여행 정보 편집에서 바꿀 수 있음)
        companion: '부모님과 둘이',
        tagline: '따뜻한 온천, 바다 너머 화산, 그리고 가을 축제.',
        highlight: '전 일정 렌터카',
        highlightSub: '실크인 2박 → 시로야마 1박',
        currency: LEGACY_CURRENCY, // 예전 앱의 금액은 모두 엔화
        days,
    };
}
