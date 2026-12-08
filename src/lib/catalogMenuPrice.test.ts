import { expect, it } from 'vitest';
import { formatCatalogMenuPrice } from './catalogDetails';

it('가격에 여행 통화와 천 단위 구분을 적용하면서 기존 가격 문구는 유지한다', () => {
    expect(formatCatalogMenuPrice('1200', 'JPY')).toBe('¥1,200');
    expect(formatCatalogMenuPrice('1200.5', 'USD')).toBe('$1,200.5');
    expect(formatCatalogMenuPrice('1200')).toBe('1,200');
    expect(formatCatalogMenuPrice('시가', 'KRW')).toBe('시가');
});
