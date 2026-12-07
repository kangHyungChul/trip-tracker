import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlaceMarker } from './PlaceMarker';
import { SamePlaceList } from './SamePlaceList';

describe('PlaceMarker', () => {
    it('방문 순서가 있으면 일정 핀, 묶인 장소 수가 있으면 배지에 표시합니다', () => {
        expect(renderToStaticMarkup(<PlaceMarker icon="restaurant" number={3} />)).toMatch(/class="pin ".*>3</);
        const grouped = renderToStaticMarkup(<PlaceMarker icon="restaurant" count={4} selected />);
        expect(grouped).toContain('candidate-badge-selected');
        expect(grouped).toContain('>4<');
        expect(renderToStaticMarkup(<PlaceMarker icon="restaurant" count={1} />)).not.toContain('pin-number');
    });

    it('같은 위치 목록은 선택된 장소를 눌림 상태로 표시합니다', () => {
        const html = renderToStaticMarkup(<SamePlaceList selectedId="b" onPick={() => undefined}
            items={[{ id: 'a', label: '가', icon: 'restaurant' }, { id: 'b', label: '나', icon: 'cafe' }]} />);
        expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
        expect(html).toContain('나');
    });
});
