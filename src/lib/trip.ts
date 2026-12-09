// 현재 여행 데이터 검증, 가져오기 및 생성.
// UI와 분리된 순수 함수만 모아 두어 Vitest로 바로 테스트할 수 있습니다.

import { isRecord as isObject } from './record';
import { iconColor, isIconColor } from './iconColors';
import { inferStopIcon, isStopIcon } from './stopIcons';
import { isPlaceCategory } from './placeCategories';
import { CURRENCY_PATTERN, DEFAULT_CURRENCY } from './currency';
import { addDays, isValidISODate, isValidTime } from './datetime';
import { BUSINESS_HOURS_KEYS, TRANSPORT_KEYS } from '../types';
import type { CostUnit, Day, Candidate, CandidateCategory, Stop, TravelMode, Trip } from '../types';


/** 날짜 개수 상한 (너무 큰 파일·실수 입력 방지) */
const MAX_DAYS = 30;
/** 하루 장소 개수 상한 */
const MAX_STOPS_PER_DAY = 100;
/** 여행 ID 형식: 클라우드 trip_key 로도 쓰이므로 schema.sql 의 검사와 같은 규칙 */
const TRIP_ID_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

/** JSON 직렬화를 이용한 깊은 복사 (데이터가 순수 JSON 이므로 충분) */
export const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * 고유 ID 생성.
 * crypto.randomUUID 는 https·localhost 에서만 동작하므로, 그 외(예: http 내부망 주소)에서는 대체 값을 씁니다.
 */
export function newId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' && globalThis.isSecureContext !== false) {
        return crypto.randomUUID();
    }
    return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// ───────────────────────── 검증 도우미 ─────────────────────────

/** 문자열이고 길이 상한 이내인지 검사 후 반환. 실패 시 message 로 오류를 던집니다. */
function str(value: unknown, max: number, message: string): string {
    if (typeof value !== 'string' || value.length > max) throw new Error(message);
    return value;
}

/** 유한한 숫자이고 [min, max] 범위인지 검사 후 반환 */
function num(value: unknown, min: number, max: number, message: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(message);
    return value;
}

/** 여행 안에서 ID 가 비어 있지 않고 중복되지 않는지 검사한 뒤 등록합니다. */
function uniqueId(value: unknown, ids: Set<string>, message: string): string {
    if (typeof value !== 'string' || !value || value.length > 200 || ids.has(value)) throw new Error(message);
    ids.add(value);
    return value;
}

// ───────────────────────── 항목별 검증 ─────────────────────────

/** 장소 후보 1개 검증. 알 수 없는 키는 버리고 정해진 필드만 새 객체로 만듭니다. */
function catalogOverrides(value: Record<string, unknown>, message: string) {
    if (value.catalogIcon !== undefined && !isStopIcon(value.catalogIcon)) throw new Error(message);
    if (value.catalogIconColor !== undefined && !isIconColor(value.catalogIconColor)) throw new Error(message);
    const region = value.region_id;
    const area = value.area_id;
    const shortDescription = value.short_description;
    if (shortDescription !== undefined && (typeof shortDescription !== 'string' || shortDescription.length > 100 || /[\r\n]/.test(shortDescription))) {
        throw new Error('장소의 한 줄 설명은 줄바꿈 없이 100자 이내로 입력해 주세요.');
    }
    if (region != null && (typeof region !== 'string' || !/^[a-z0-9-]{1,64}$/.test(region))) throw new Error('장소의 대지역 ID를 확인해 주세요.');
    if (area != null && (typeof area !== 'string' || typeof region !== 'string'
        || !area.startsWith(region + ':') || !/^[a-z0-9-]{1,64}$/.test(area.slice(region.length + 1)))) {
        throw new Error('장소의 소지역 ID와 대지역 ID를 확인해 주세요.');
    }
    return {
        ...(value.catalogDetached === true ? { catalogDetached: true as const } : {}),
        ...(value.catalogKeepPosition === true ? { catalogKeepPosition: true as const } : {}),
        ...(value.catalogPlaceId !== undefined ? { catalogPlaceId: str(value.catalogPlaceId, 100, message) } : {}),
        ...(value.catalogIcon !== undefined ? { catalogIcon: value.catalogIcon } : {}),
        ...(value.catalogIconColor !== undefined ? { catalogIconColor: value.catalogIconColor } : {}),
        ...(region !== undefined ? { region_id: region } : {}),
        ...(area !== undefined ? { area_id: area } : {}),
        ...(shortDescription !== undefined ? { short_description: shortDescription } : {}),
    };
}

function validateCandidate(value: unknown, ids: Set<string>): Candidate {
    const message = '장소 후보 항목 형식을 확인하세요.';
    if (!isObject(value)) throw new Error(message);
    const id = uniqueId(value.id, ids, '중복되거나 잘못된 후보 ID입니다.');
    if (!isPlaceCategory(value.category)) throw new Error(message);
    if (value.iconColor !== undefined && !isIconColor(value.iconColor)) throw new Error('아이콘 색상을 확인해 주세요.');
    const name = str(value.name, 10000, message);
    const query = str(value.query, 10000, message);
    if (!name.trim() || !query.trim()) throw new Error('장소 후보 이름과 구글지도 검색어가 필요합니다.');
    // 좌표는 "둘 다 숫자" 또는 "둘 다 null(위치 미정)" 만 허용합니다.
    const coordMessage = '장소 후보의 지도 좌표가 올바르지 않습니다.';
    const hasCoords = value.lat !== null || value.lng !== null;
    return {
        id,
        ...catalogOverrides(value, message),
        ...(value.note !== undefined ? { note: str(value.note, 3000, message) } : {}),
        category: value.category as CandidateCategory,
        iconColor: iconColor(value.iconColor as string | undefined),
        name,
        query,
        ...(value.localQuery === undefined ? {} : { localQuery: str(value.localQuery, 10000, message) }),
        ...(value.googleMapsUrl === undefined ? {} : { googleMapsUrl: str(value.googleMapsUrl, 2000, message) }),
        lat: hasCoords ? num(value.lat, -90, 90, coordMessage) : null,
        lng: hasCoords ? num(value.lng, -180, 180, coordMessage) : null,
        menu: str(value.menu, 10000, message),
        budget: str(value.budget, 10000, message),
        kind: str(value.kind, 10000, message),
        businessHours: optionalTextFields(value.businessHours, BUSINESS_HOURS_KEYS),
        hours: str(value.hours, 10000, message),
        parking: str(value.parking, 10000, message),
        source: str(value.source, 10000, message),
    };
}

/** 장소 1개 검증. ids 는 여행 전체 일정·후보 ID 중복을 막기 위한 집합입니다. */
function optionalTextFields<K extends string>(value: unknown, keys: readonly K[]): Partial<Record<K, string>> | undefined {
    if (value === undefined) return undefined;
    const message = '교통 또는 영업 정보 형식을 확인하세요.';
    if (!isObject(value)) throw new Error(message);
    const entries = keys.flatMap(key => value[key] === undefined ? [] : [[key, str(value[key], 3000, message)]]);
    return Object.fromEntries(entries);
}

function validateStop(value: unknown, ids: Set<string>): Stop {
    const message = '장소 데이터 형식을 확인하세요.';
    if (!isObject(value)) throw new Error(message);
    const id = uniqueId(value.id, ids, '중복되거나 잘못된 장소 ID입니다.');
    const title = str(value.title, 12000, message);
    const query = str(value.query, 12000, message);
    if (!title.trim() || !query.trim()) throw new Error('장소명과 구글지도 검색어가 필요합니다.');
    const start = str(value.start, 5, message);
    const end = str(value.end, 5, message);
    if (!isValidTime(start) || !isValidTime(end)) throw new Error('방문 시각은 HH:mm 형식이어야 합니다.');
    // 위도 -90~90, 경도 -180~180 범위만 허용합니다.
    const coordMessage = '지도 좌표가 올바르지 않습니다.';
    const lat = num(value.lat, -90, 90, coordMessage);
    const lng = num(value.lng, -180, 180, coordMessage);
    const amountMessage = '금액 형식을 확인하세요.';
    const amount = num(value.amount, 0, 10_000_000, amountMessage);
    const extraAmount = num(value.extraAmount, 0, 10_000_000, amountMessage);
    if (value.unit !== 'adult' && value.unit !== 'vehicle') throw new Error(amountMessage);
    if (value.mode !== 'driving' && value.mode !== 'walking' && value.mode !== 'transit') throw new Error(message);
    if (value.icon !== undefined && !isStopIcon(value.icon)) throw new Error('지도 아이콘 종류를 확인하세요.');
    if (value.category !== undefined && !isPlaceCategory(value.category)) throw new Error('장소 카테고리를 확인해 주세요.');
    if (value.iconColor !== undefined && !isIconColor(value.iconColor)) throw new Error('아이콘 색상을 확인해 주세요.');
    return {
        id,
        start,
        end,
        timeNote: str(value.timeNote, 200, message),
        title,
        query,
        ...(value.localQuery === undefined ? {} : { localQuery: str(value.localQuery, 10000, message) }),
        lat,
        lng,
        duration: str(value.duration, 12000, message),
        fee: str(value.fee, 12000, message),
        amount,
        unit: value.unit as CostUnit,
        extraAmount,
        parking: str(value.parking, 12000, message),
        parkingQuery: str(value.parkingQuery, 12000, message),
        note: str(value.note, 12000, message),
        source: str(value.source, 12000, message),
        kind: str(value.kind, 12000, message),
        ...(value.category === undefined ? {} : { category: value.category }),
        icon: value.icon ?? inferStopIcon(str(value.kind, 12000, message)),
        iconColor: iconColor(value.iconColor as string | undefined),
        ...catalogOverrides(value, message),
        ...(value.sourceCandidateId !== undefined ? { sourceCandidateId: str(value.sourceCandidateId, 200, message) } : {}),
        transport: optionalTextFields(value.transport, TRANSPORT_KEYS),
        businessHours: optionalTextFields(value.businessHours, BUSINESS_HOURS_KEYS),
        mode: value.mode as TravelMode,
        // 체크 여부는 누락돼도 false 로 보정합니다.
        done: !!value.done,
    };
}

/** 날짜 1개 검증 */
function validateDay(value: unknown, dayIds: Set<string>, itemIds: Set<string>): Day {
    const message = '날짜 형식이 올바르지 않습니다.';
    if (!isObject(value)) throw new Error(message);
    const id = uniqueId(value.id, dayIds, message);
    if (!Array.isArray(value.stops) || value.stops.length > MAX_STOPS_PER_DAY) throw new Error(message);
    const date = str(value.date, 10, message);
    if (!isValidISODate(date)) throw new Error('날짜는 YYYY-MM-DD 형식이어야 합니다.');
    return {
        id,
        date,
        dateNote: str(value.dateNote, 100, message),
        title: str(value.title, 300, message),
        subtitle: str(value.subtitle, 300, message),
        hotel: str(value.hotel, 300, message),
        pace: str(value.pace, 300, message),
        warning: str(value.warning, 3000, message),
        tight: !!value.tight,
        costNote: str(value.costNote, 1000, message),
        stops: value.stops.map(stop => validateStop(stop, itemIds)),
    };
}

/**
 * version 3 여행 데이터를 검증하고, 정해진 필드만 담은 새 객체를 반환합니다.
 * 잘못된 값이 있으면 사용자에게 보여줄 한국어 메시지로 Error 를 던집니다.
 */
export function validateTrip(value: unknown): Trip {
    if (!isObject(value) || value.version !== 3 || !Array.isArray(value.days)) {
        throw new Error('이 앱의 여행 일정 백업 파일이 아닙니다.');
    }
    if (typeof value.id !== 'string' || !TRIP_ID_PATTERN.test(value.id)) throw new Error('여행 ID 형식이 올바르지 않습니다.');
    if (value.days.length > MAX_DAYS) throw new Error(`날짜는 최대 ${MAX_DAYS}일까지입니다.`);
    if (!Number.isInteger(value.travelers) || (value.travelers as number) < 1 || (value.travelers as number) > 20) {
        throw new Error('여행 인원은 1~20명이어야 합니다.');
    }
    if (typeof value.title !== 'string' || !value.title.trim() || value.title.length > 100) throw new Error('여행 제목을 확인하세요.');
    if (typeof value.notes !== 'string' || value.notes.length > 10000) throw new Error('메모를 확인하세요.');
    const message = '여행 소개 문구를 확인하세요.';
    // 통화: 없으면(통화 기능 이전 데이터) 엔화로 보정, 있으면 세 글자 코드여야 합니다.
    const currency = value.currency === undefined ? DEFAULT_CURRENCY : value.currency;
    if (typeof currency !== 'string' || !CURRENCY_PATTERN.test(currency)) throw new Error('통화 코드는 KRW·JPY 같은 영문 대문자 세 글자여야 합니다.');
    // 날짜 ID 는 날짜끼리, 일정·후보 ID는 서로 섞여도(지도 선택에 같은 ID 공간을 씀) 중복되면 안 됩니다.
    const dayIds = new Set<string>();
    const itemIds = new Set<string>();
    const trip: Trip = {
        version: 3,
        id: value.id,
        title: value.title,
        companion: str(value.companion, 300, message),
        tagline: str(value.tagline, 300, message),
        highlight: str(value.highlight, 300, message),
        highlightSub: str(value.highlightSub, 300, message),
        travelers: value.travelers as number,
        currency,
        notes: value.notes,
        days: value.days.map(day => validateDay(day, dayIds, itemIds)),
    };
    if (value.baseRegion === null) trip.baseRegion = null;
    else if (value.baseRegion !== undefined) {
        const base = value.baseRegion;
        if (!isObject(base) || typeof base.region !== 'string' || typeof base.area !== 'string'
            || !/^[a-z0-9-]{1,64}$/.test(base.region) || !/^[a-z0-9-]{0,64}$/.test(base.area)) {
            throw new Error('여행 기본 지역을 확인하세요.');
        }
        trip.baseRegion = { region: base.region, area: base.area };
    }
    if (value.candidates !== undefined && (!Array.isArray(value.candidates) || value.candidates.length > 3000)) throw new Error('장소 후보 목록을 확인하세요.');
    trip.candidates = ((value.candidates ?? []) as unknown[]).map(item => validateCandidate(item, itemIds));
    if (trip.candidates.length > 3000) throw new Error('장소 후보는 여행당 최대 3000개입니다.');
    // 선택 필드는 문자열일 때만 유지합니다.
    if (value.timeZone !== undefined) {
        const timeZone = str(value.timeZone, 100, '현지 시간대를 확인하세요.');
        if (timeZone) new Intl.DateTimeFormat('en', { timeZone });
        trip.timeZone = timeZone || undefined;
    }
    if (typeof value.checkedAt === 'string') trip.checkedAt = value.checkedAt.slice(0, 50);
    if (typeof value.updatedAt === 'string') trip.updatedAt = value.updatedAt.slice(0, 50);
    return trip;
}

/**
 * 저장소·백업·클라우드에서 읽은 임의의 값을 현재 형식(version 3)의 Trip 으로 검증합니다.
 * @param options.id 지정하면 여행 ID 를 이 값으로 고정합니다. (클라우드 trip_key·현재 여행에 불러오기)
 */
export function parseTrip(value: unknown, options: { id?: string } = {}): Trip {
    return validateTrip(options.id && isObject(value) ? { ...value, id: options.id } : value);
}

// ───────────────────────── 새 항목 기본값 ─────────────────────────

/** 장소 추가 시 편집 화면의 기본값 (id 는 저장할 때, 좌표는 구글지도에서 가져올 때 정해짐) */
export function blankStop(): Omit<Stop, 'id' | 'lat' | 'lng'> {
    return {
        start: '', end: '', timeNote: '', title: '', query: '', duration: '30분',
        fee: '무료 또는 현장 확인', amount: 0, unit: 'adult', extraAmount: 0,
        parking: '주차 여부·요금 확인', parkingQuery: '', note: '', source: '',
        kind: '관광', icon: 'sightseeing', mode: 'driving', done: false,
    };
}

/** 장소 후보 추가 시 빈 값 (좌표는 위치를 가져오기 전까지 null) */
export function blankCandidate(): Omit<Candidate, 'id'> {
    return { category: 'sightseeing', name: '', query: '', lat: null, lng: null, menu: '', budget: '', kind: '', hours: '', parking: '', source: '' };
}

/** 날짜 추가 시 기본값 (id 는 저장할 때 부여) */
export function blankDay(date = ''): Omit<Day, 'id'> {
    return { date, dateNote: '', title: '새로운 하루', subtitle: '', hotel: '', pace: '', warning: '', tight: false, costNote: '', stops: [] };
}

/** 이름만으로 새 여행 만들기 (날짜는 나중에 하나씩 추가) */
export function tripDateCount(start: string, end: string): number | undefined {
    if (!start && !end) return 0;
    if (!isValidISODate(start) || !isValidISODate(end)) return undefined;
    const count = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
    return count >= 1 && count <= MAX_DAYS ? count : undefined;
}

export function createTrip(title: string, baseRegion?: Trip['baseRegion'], start = '', end = ''): Trip {
    const count = tripDateCount(start, end);
    if (count === undefined) throw new Error('여행 기간은 1~' + MAX_DAYS + '일로 지정해 주세요.');
    const days = Array.from({ length: count }, (_, index): Day => ({
        id: newId(), date: addDays(start, index), title: (index + 1) + '일차',
        dateNote: '', subtitle: '', hotel: '', pace: '', warning: '', tight: false, costNote: '', stops: [],
    }));
    return validateTrip({
        version: 3, id: newId(), title: title.trim(), companion: '', tagline: '', highlight: '', highlightSub: '',
        travelers: 2, currency: DEFAULT_CURRENCY, notes: '', days, baseRegion,
    });
}
