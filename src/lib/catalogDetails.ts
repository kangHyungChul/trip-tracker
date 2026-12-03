import type { CandidateCategory } from '../types';

const food = [['menu', '대표 메뉴'], ['price', '가격대'], ['reservation', '예약 안내'], ['lastOrder', '라스트오더']] as const;
const visit = [['admission', '입장료'], ['lastEntry', '마지막 입장'], ['reservation', '예약 안내'], ['entrance', '입구 안내']] as const;
const transit = [['line', '노선'], ['platform', '터미널·승강장'], ['exit', '출구 안내']] as const;
const fields: Partial<Record<CandidateCategory, readonly (readonly [string, string])[]>> = {
    restaurant: food, cafe: food, sightseeing: visit, museum: visit, park: visit, activity: visit, mountain: visit, beach: visit,
    hotel: [['checkIn', '체크인'], ['checkOut', '체크아웃'], ['luggage', '짐 보관']],
    shopping: [['stores', '주요 매장·품목'], ['taxFree', '면세 안내']],
    airport: transit, subway: transit, train: transit, bus: transit, ferry: transit,
    parking: [['price', '주차 요금'], ['entrance', '차량 입구']],
    luggage: [['price', '보관 요금'], ['conditions', '보관 조건']],
};
export const categoryPlaceFields = (category: CandidateCategory) => fields[category] ?? [];

