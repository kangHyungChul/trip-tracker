import { StopIcon } from './StopIcon';
import { DEFAULT_CANDIDATE_COLOR, iconMarkerStyle } from '../lib/iconColors';
import type { StopIcon as IconName } from '../lib/stopIcons';

interface Props {
    icon: IconName;
    color?: string;
    selected?: boolean;
    /** 방문 순서. 있으면 일정 핀(.pin), 없으면 장소 배지(.candidate-badge) */
    number?: number;
    /** 같은 위치에 묶인 장소 수 (장소 배지 오른쪽 위에 표시) */
    count?: number;
}

/** 지도 마커 공통 모양. 여행 지도·장소 탐색·관리자 지도가 같은 색상·대비 규칙을 씁니다. 좌표는 마커 가운데(anchor -50%)에 둡니다. */
export function PlaceMarker({ icon, color, selected = false, number, count }: Props) {
    const stop = number !== undefined;
    const grouped = !stop && count !== undefined && count > 1;
    const badge = stop ? number : grouped ? count : undefined;
    const markerClass = stop ? `pin ${selected ? 'pin-selected' : ''}`
        : `candidate-badge${selected ? ' candidate-badge-selected' : ''}${grouped ? ' candidate-badge-grouped' : ''}`;
    return <span className="place-marker-target">
        <span className={markerClass} style={iconMarkerStyle(color ?? (stop ? undefined : DEFAULT_CANDIDATE_COLOR))}>
            <StopIcon name={icon} className={selected && !grouped ? 'size-[18px]' : 'size-4'} />
            {badge !== undefined && <span className="pin-number">{badge}</span>}
        </span>
    </span>;
}
