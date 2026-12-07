import { AdvancedMarker } from '@vis.gl/react-google-maps';
import type { LatLng } from '../lib/coordinates';

/** 지도 위 '내 위치' 파란 점 (여행 지도·장소 탐색 공통) */
export function MyLocationMarker({ position }: { position: LatLng | null }) {
    if (!position) return null;
    return (
        <AdvancedMarker position={position} title="내 위치" anchorLeft="-50%" anchorTop="-50%" zIndex={2000}>
            <span className="block size-4 rounded-full border-[3px] border-white bg-[#267ac2] shadow-[0_0_0_4px_#267ac240]" />
        </AdvancedMarker>
    );
}
