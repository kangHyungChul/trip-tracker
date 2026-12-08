// 여행 데이터 검증·변환·계산 테스트.
// 실행: npm test

import { describe, expect, it } from 'vitest';
import seed from '../test/fixtures/sample-trip.json';
import { currencySymbol, formatMoney, isCurrencyCode, normalizeCurrency } from './currency';
import { gmaps, placeMapsUrl, safeURL } from './links';
import { checkPublicKey } from './supabaseKey';
import { dayCost } from './tripCost';
import { candidateMatches, stopMatches } from './tripSearch';
import { clone, createTrip, parseTrip, validateTrip } from './trip';
import type { Trip } from '../types';
import { STOP_ICON_LABELS } from './stopIcons';

/** 테스트마다 원본을 건드리지 않도록 검증된 복사본을 만듭니다. */
const freshSeed = (): Trip => parseTrip(clone(seed));

describe('예시 여행 시드 (version 3)', () => {
    it('검증을 통과한다', () => {
        expect(() => freshSeed()).not.toThrow();
        expect(freshSeed().id).toBe(seed.id);
    });

    it('모든 장소·맛집의 길찾기 링크가 검색어를 정확히 인코딩한다', () => {
        for (const day of freshSeed().days) {
            for (const stop of day.stops) {
                const url = new URL(gmaps(stop.query, true, stop.mode));
                expect(url.hostname).toBe('www.google.com');
                expect(url.searchParams.get('destination')).toBe(stop.query);
                expect(stop.parking.trim()).not.toBe('');
                expect(stop.fee.trim()).not.toBe('');
            }
            for (const food of freshSeed().candidates ?? []) {
                expect(new URL(gmaps(food.query, true)).searchParams.get('destination')).toBe(food.query);
                expect(safeURL(food.source)).not.toBe('');
            }
        }
    });

    it('공통 후보함의 좌표와 ID를 보존하고 저장 형식 그대로 다시 읽힌다', () => {
        const trip = freshSeed();
        const foods = trip.candidates!;
        expect(foods.length).toBeGreaterThan(20);
        expect(foods.every(food => food.lat !== null && food.lng !== null)).toBe(true);
        expect(foods.some(food => food.category === 'cafe')).toBe(true);
        expect(foods.map(food => food.id)).toEqual(seed.candidates.map(food => food.id));
        expect(validateTrip(trip)).toEqual(trip);
        expect(parseTrip(JSON.parse(JSON.stringify(trip)))).toEqual(trip);
    });

    it('요청한 핵심 장소와 시간 분해가 들어 있다', () => {
        const trip = freshSeed();
        const day3 = trip.days[2].stops.map(stop => stop.id);
        for (const id of ['yuno', 'kuro', 'arimura', 'akamizu', 'aqua', 'sengan', 'night']) expect(day3).toContain(id);
        expect(trip.days[3].stops.some(stop => stop.id === 'budgetback')).toBe(true);
        const night = trip.days[2].stops.find(stop => stop.id === 'night')!;
        expect([night.start, night.end]).toEqual(['18:50', '20:20']);
        expect(trip.days.map(day => day.date)).toEqual(['2026-10-31', '2026-11-01', '2026-11-02', '2026-11-03']);
    });
});

describe('validateTrip: 잘못된 데이터 거부', () => {
    it('모든 지도 아이콘을 저장·백업 왕복 시 보존한다', () => {
        for (const icon of Object.keys(STOP_ICON_LABELS)) {
            const trip = freshSeed();
            Object.assign(trip.days[0].stops[0], { icon });
            expect(parseTrip(JSON.parse(JSON.stringify(trip))).days[0].stops[0].icon).toBe(icon);
        }
    });
    it('아이콘 없는 기존 백업은 종류를 참고하고 명시한 아이콘은 유지한다', () => {
        const trip = freshSeed();
        delete trip.days[0].stops[0].icon;
        trip.days[0].stops[0].kind = '숙소';
        expect(validateTrip(trip).days[0].stops[0].icon).toBe('hotel');
        trip.days[0].stops[0].icon = 'cafe';
        expect(validateTrip(trip).days[0].stops[0].icon).toBe('cafe');
    });
    it('알 수 없는 아이콘은 거부한다', () => {
        const trip = freshSeed();
        Object.assign(trip.days[0].stops[0], { icon: 'invalid' });
        expect(() => validateTrip(trip)).toThrow('아이콘');
    });
    // 각 함수가 시드를 한 군데씩 망가뜨립니다.
    const breakers: [string, (trip: Trip) => void][] = [
        ['위도 범위 초과', trip => { trip.days[0].stops[0].lat = 999; }],
        ['음수 금액', trip => { trip.days[0].stops[0].amount = -1; }],
        ['음수 추가 고정비', trip => { trip.days[0].stops[0].extraAmount = -1; }],
        ['장소 ID 중복', trip => { trip.days[0].stops.push(trip.days[0].stops[0]); }],
        ['장소·맛집 ID 중복', trip => { trip.candidates![0].id = trip.days[0].stops[0].id; }],
        ['맛집 좌표 한쪽만', trip => { trip.candidates![0].lng = null; }],
        ['맛집 종류 오류', trip => { (trip.candidates![0] as unknown as { category: string }).category = 'bar'; }],
        ['시각 형식 오류', trip => { trip.days[0].stops[0].start = '25:00'; }],
        ['날짜 형식 오류', trip => { trip.days[0].date = '10.31'; }],
        ['없는 날짜', trip => { trip.days[0].date = '2026-02-30'; }],
        ['인원 0명', trip => { trip.travelers = 0; }],
        ['날짜 ID 중복', trip => { trip.days[1].id = trip.days[0].id; }],
        ['여행 ID 형식', trip => { trip.id = '한글 아이디'; }],
        ['알 수 없는 이동수단', trip => { (trip.days[0].stops[0] as unknown as { mode: string }).mode = 'flying'; }],
        ['통화 코드 소문자', trip => { trip.currency = 'krw'; }],
        ['통화 코드 길이', trip => { trip.currency = 'KR'; }],
    ];
    it.each(breakers)('%s', (_name, breakTrip) => {
        const trip = freshSeed();
        breakTrip(trip);
        expect(() => validateTrip(trip)).toThrow();
    });

    it('날짜 0개(새 여행)부터 여러 날까지 허용한다', () => {
        expect(createTrip('새 여행').days).toHaveLength(0);
        const longer = freshSeed();
        longer.days.push({ ...clone(longer.days[0]), id: 'day-extra', stops: [] });
        expect(validateTrip(longer).days).toHaveLength(5);
    });

    it('맛집 위치 미정(null)을 허용한다', () => {
        const trip = freshSeed();
        trip.candidates![0].lat = null;
        trip.candidates![0].lng = null;
        expect(validateTrip(trip).candidates![0].lat).toBeNull();
    });

    it('알 수 없는 키는 제거한다', () => {
        const trip = { ...freshSeed(), restaurantGroups: {} };
        expect(validateTrip(trip)).not.toHaveProperty('restaurantGroups');
    });
});

describe('통화', () => {
    it('통화가 빠져 있으면 기본 통화(KRW)로 본다', () => {
        const { currency: _omit, ...withoutCurrency } = freshSeed();
        expect(validateTrip(withoutCurrency).currency).toBe('KRW');
    });

    it('새 여행은 원화(KRW)로 시작한다', () => {
        expect(createTrip('새 여행').currency).toBe('KRW');
    });

    it('통화 코드 정규화·검사', () => {
        expect(normalizeCurrency(' usd ')).toBe('USD');
        expect(isCurrencyCode('USD')).toBe(true);
        expect(isCurrencyCode('usd')).toBe(false); // 저장 형식은 대문자만
        expect(isCurrencyCode('US')).toBe(false);
    });

    it('통화별 기호·소수 자릿수로 금액을 표시한다', () => {
        expect(formatMoney(19500, 'KRW')).toBe('₩19,500');
        expect(formatMoney(1950, 'JPY')).toBe('¥1,950');
        expect(formatMoney(19.5, 'USD')).toBe('$19.5');
        expect(currencySymbol('KRW')).toBe('₩');
    });
});

describe('불러오기', () => {
    it('ID 를 지정하면 그 값으로 고정한다 (클라우드 trip_key)', () => {
        expect(parseTrip(freshSeed(), { id: 'other-trip' }).id).toBe('other-trip');
    });

    it('알 수 없는 버전은 거부한다', () => {
        expect(() => parseTrip({ ...freshSeed(), version: 4 })).toThrow();
        expect(() => parseTrip(null)).toThrow();
        expect(() => parseTrip({ ...freshSeed(), version: 2 })).toThrow();
    });
});

describe('비용 계산', () => {
    it('1인당은 인원수를 곱하고 차량·추가 고정비는 1회만 더한다', () => {
        const day = freshSeed().days[2];
        const expected = day.stops.reduce((sum, stop) => sum + (stop.unit === 'adult' ? stop.amount * 3 : stop.amount) + stop.extraAmount, 0);
        expect(dayCost(day, 3)).toBe(expected);
        // 센간엔 주차 500 이 포함되어야 함
        const withoutExtra = day.stops.reduce((sum, stop) => sum + (stop.unit === 'adult' ? stop.amount * 2 : stop.amount), 0);
        expect(dayCost(day, 2)).toBe(withoutExtra + 500);
    });
});

describe('검색', () => {
    const trip = freshSeed();
    const stop = trip.days[2].stops.find(item => item.id === 'sengan')!;
    const food = trip.candidates!.find(item => item.name === '센간엔 차료')!;

    it('장소는 이름·메모로, 맛집은 이름·메뉴로 찾는다', () => {
        expect(stopMatches(stop, '센간엔')).toBe(true);
        expect(stopMatches(stop, '')).toBe(true);
        expect(candidateMatches(food, '시로쿠마')).toBe(true);
    });

    it('URL·좌표 문자열에는 걸리지 않는다', () => {
        expect(stopMatches(stop, 'https')).toBe(false);
        expect(stopMatches(stop, 'senganen.jp')).toBe(false);
        expect(stopMatches(stop, String(stop.lat))).toBe(false);
        expect(candidateMatches(food, 'https')).toBe(false);
    });
});

describe('링크·키 안전 처리', () => {
    it('http(s) 외의 URL 은 막는다', () => {
        expect(safeURL('javascript:alert(1)')).toBe('');
        expect(safeURL('data:text/html,test')).toBe('');
        expect(safeURL('')).toBe('');
        expect(safeURL('https://example.com/a')).toBe('https://example.com/a');
    });

    it('장소 지도 링크는 공유 링크, 현지어 이름과 주소, 좌표 순서로 사용한다', () => {
        const place = { name: '가고시마 중앙역', localName: '鹿児島中央駅', address: '鹿児島市中央町', lat: 31.58, lng: 130.54 };
        const shared = 'https://maps.app.goo.gl/Example';
        expect(placeMapsUrl({ ...place, url: shared })).toBe(shared);
        expect(new URL(placeMapsUrl({ ...place, url: 'https://example.com' })).searchParams.get('query')).toBe('鹿児島中央駅 鹿児島市中央町');
        expect(new URL(placeMapsUrl({ ...place, localName: '', address: '', query: '31.58,130.54' })).searchParams.get('query')).toBe(place.name);
        expect(new URL(placeMapsUrl({ name: '', lat: 31.58, lng: 130.54 })).searchParams.get('query')).toBe('31.58,130.54');
    });

    it('도보 길찾기 모드', () => {
        expect(new URL(gmaps('鹿児島中央駅', true, 'walking')).searchParams.get('travelmode')).toBe('walking');
    });

    it('Supabase 공개 키만 허용한다', () => {
        // JWT 형식 테스트용: payload 만 의미 있고 서명은 임의 값
        const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.sig`;
        expect(checkPublicKey('sb_publishable_abc')).toBeNull();
        expect(checkPublicKey(jwt('anon'))).toBeNull();
        expect(checkPublicKey('sb_secret_abc')).not.toBeNull();
        expect(checkPublicKey(jwt('service_role'))).not.toBeNull();
        expect(checkPublicKey('random')).not.toBeNull();
    });

});
