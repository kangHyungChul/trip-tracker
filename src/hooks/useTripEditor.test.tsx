import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { useTripEditor, type TripEditor, type TripEditorUi } from './useTripEditor';
import { TripToolsMenu } from '../components/TripToolsMenu';
import { blankDay, parseTrip } from '../lib/trip';
import seed from '../test/fixtures/sample-trip.json';
import type { Trip } from '../types';

// 주 메뉴는 주소(hash) 구독을 써서 서버 렌더링 테스트에서는 간단한 대체 요소로 바꿉니다.
vi.mock('../components/MemberNavigation', () => ({ MemberNavigationLinks: () => <nav>나의 여행</nav> }));

/** 훅을 한 번 렌더링해 편집기와, 저장된 여행·화면 콜백 기록을 돌려줍니다. */
function setup() {
    let current: Trip = parseTrip(seed);
    const ui: TripEditorUi = { select: vi.fn(), deselect: vi.fn(), close: vi.fn(), selectDay: vi.fn(), showStop: vi.fn(), resetList: vi.fn() };
    const store = {
        getTrip: () => current,
        commit: (next: Trip) => { current = next; },
        update: (recipe: (trip: Trip) => Trip) => { current = recipe(current); },
    };
    let editor!: TripEditor;
    function Probe() {
        editor = useTripEditor({ trip: current, day: current.days[0], ...store, ui });
        return null;
    }
    renderToStaticMarkup(<Probe />);
    return { editor, ui, get trip() { return current; } };
}

describe('여행 편집 동작', () => {
    it('새 일정을 그 날짜 끝에 저장하고 선택·창 닫기를 알린다', () => {
        const state = setup();
        const before = state.trip.days[0].stops.length;
        const { id: _id, ...input } = state.trip.days[0].stops[0];
        state.editor.saveStop({ ...input, title: '새 장소' });
        const stops = state.trip.days[0].stops;
        expect(stops).toHaveLength(before + 1);
        expect(stops.at(-1)?.title).toBe('새 장소');
        expect(state.ui.select).toHaveBeenCalledWith(stops.at(-1)?.id);
        expect(state.ui.close).toHaveBeenCalledWith('editStop');
    });

    it('날짜를 추가하면 그 날짜로 이동한다', () => {
        const state = setup();
        const { stops: _stops, ...fields } = blankDay();
        state.editor.saveDay(null, { ...fields, title: '추가 일정' });
        const added = state.trip.days.at(-1)!;
        expect(added.title).toBe('추가 일정');
        expect(state.ui.selectDay).toHaveBeenCalledWith(added.id);
    });

    it('일정 한 건을 바로 삭제하고 선택을 해제한다', () => {
        const state = setup();
        const before = state.trip.days[0].stops.length;
        const id = state.trip.days[0].stops[0].id;
        state.editor.deleteStop(id);
        expect(state.trip.days[0].stops).toHaveLength(before - 1);
        expect(state.ui.deselect).toHaveBeenCalledWith(id);
    });
});

describe('여행 도구 메뉴', () => {
    const props = { onShare: () => {}, onEditInfo: () => {}, onOverview: () => {}, onStorage: () => {}, onExport: () => {} };
    it('보기 전용 메뉴에 백업과 전체 보기를 표시한다', () => {
        const markup = renderToStaticMarkup(<TripToolsMenu variant="desktop" triggerClassName="" editable={false} owner={false} {...props} />);
        expect(markup).toContain('백업 내려받기');
        expect(markup).not.toContain('여행 편집');
    });
    it('휴대폰 메뉴는 소유자에게 여행 공유와 주 메뉴를 함께 보여 준다', () => {
        const markup = renderToStaticMarkup(<TripToolsMenu variant="phone" triggerClassName="" editable owner {...props} />);
        expect(markup).toContain('여행 공유');
        expect(markup).toContain('저장·백업');
        expect(markup).toContain('나의 여행');
    });
});
