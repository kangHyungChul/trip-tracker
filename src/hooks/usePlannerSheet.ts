// 휴대폰·좁은 화면의 지도 + 바텀시트 상태. (시트 높이 단계, 단계별 높이, 경로 안내 패널)

import { useRef, useState } from 'react';
import type { SheetHeights, SheetSnap } from '../components/BottomSheet';

export function usePlannerSheet() {
    /** 바텀시트 높이 단계. 처음에는 절반 높이로 목록 일부를 보여줍니다. */
    const [snap, updateSnap] = useState<SheetSnap>('half');
    /** 바텀시트 단계별 높이(px). BottomSheet 가 화면 크기를 재서 알려 줍니다. */
    const [heights, setHeights] = useState<SheetHeights>({ peek: 0, half: 0, full: 0 });
    const [routePanelOpen, setRoutePanelOpen] = useState(false);
    /** 바텀시트 목록 스크롤 영역 */
    const scrollerRef = useRef<HTMLDivElement>(null);
    /** 시트를 올리면 지도 아래쪽의 경로 안내 패널은 닫습니다. (손잡이만 남긴 peek 일 때만 함께 보임) */
    const setSnap = (next: SheetSnap) => {
        updateSnap(next);
        if (next !== 'peek') setRoutePanelOpen(false);
    };
    return { snap, setSnap, heights, setHeights, routePanelOpen, setRoutePanelOpen, scrollerRef };
}
