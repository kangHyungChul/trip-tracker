import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PlaceIconPicker } from './PlaceIconPicker';
import { RoutePanel } from './RoutePanel';
import { buildRouteBatches } from '../lib/routes';
import { PlannerHeading } from './PlannerHeading';
import { STOP_ICON_LABELS } from '../lib/stopIcons';
import { parseTrip } from '../lib/trip';
import seed from '../test/fixtures/sample-trip.json';

describe('일정·후보 공통 UI', () => {
    it('저장된 경로 선만 있어도 최신 조회 버튼과 구간 안내를 표시한다', () => {
        const stops = parseTrip(seed).days[0].stops.slice(0, 2);
        const [batch] = buildRouteBatches(stops);
        const results = [{ batch, data: { path: [{ lat: 31, lng: 130 }, { lat: 32, lng: 131 }], legs: [], warnings: [], geometryOnly: true } }];
        const markup = renderToStaticMarkup(<RoutePanel
            stops={stops} variant="panel" open bottomInset={0} routeColor="#123456"
            setOpen={() => {}} setRouteColor={() => {}}
            route={{
                currentRoute: { key: 'test', scope: null, loading: false, error: '', results },
                routesVisible: false, routeResults: undefined, hasRoutePaths: true, hadRoute: true,
                setRoutesVisible: () => {}, calculateRoutes: async () => {},
            }}
        />);
        expect(markup).toContain('최신 경로 조회');
        expect(markup).toContain('이전 경로');
    });

    it('아이콘 이름은 툴팁·접근성 이름에만 두고 화면에는 아이콘만 표시한다', () => {
        const markup = renderToStaticMarkup(<PlaceIconPicker value="hotel" color="#ffffff" onChange={() => {}} onColorChange={() => {}} />);
        const visibleText = markup.replace(/<[^>]+>/g, '');
        for (const label of Object.values(STOP_ICON_LABELS)) {
            expect(visibleText).not.toContain(label);
            expect(markup).toContain(`aria-label="${label}"`);
        }
        expect(markup).toContain('type="color"');
        expect(markup).toContain('background-color:#ffffff;color:#182c38');
    });
    it.each(['desktop', 'phone', 'regular'] as const)('%s에서도 탭에 맞는 추가 버튼과 날짜 편집을 표시한다', layout => {
        const props = { day: parseTrip(seed).days[0], tripTitle: '여행', layout, onEditDay: () => {}, onAdd: () => {} };
        const route = renderToStaticMarkup(<PlannerHeading {...props} candidates={false} />);
        const candidates = renderToStaticMarkup(<PlannerHeading {...props} candidates />);
        expect(route).toContain('장소 추가');
        expect(route).toContain('aria-label="날짜 편집"');
        expect(candidates).toContain('후보 추가');
        expect(candidates).not.toContain('장소 추가');
        expect(candidates).not.toContain('aria-label="날짜 편집"');
    });
});
