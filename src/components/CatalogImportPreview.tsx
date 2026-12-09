import { isLatLng } from '../lib/coordinates';
import type { CatalogImportEntry } from '../lib/catalogDataImport';
import { catalogRegionOf, type Region } from '../lib/catalogRegions';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { CatalogPlaceDetail } from './CatalogPlaceDetail';
import { PlaceMarker } from './PlaceMarker';
import { PlacePositionMap } from './PlacePositionMap';
import type { CatalogImage } from '../lib/catalogImages';

export function CatalogImportPreview({ id, place, regions, images }: {
    id: string;
    place: CatalogImportEntry['place'];
    regions: readonly Region[];
    images?: readonly CatalogImage[];
}) {
    const preview: CatalogPlace = {
        local_name: '', aliases: '', address: '', description: '', hours: '', website: '',
        lat: null, lng: null, ...place, id,
    };
    const marker = catalogPlaceMarker(preview);
    const position = isLatLng(preview) ? { lat: preview.lat, lng: preview.lng } : null;
    const facts = [
        ['현지어 이름', preview.local_name],
        ['지역', preview.region_id ? catalogRegionOf(preview, regions).label : '미분류 지역'],
        ['좌표', position ? `${position.lat}, ${position.lng}` : '좌표 없음'],
        ['검색 별칭', preview.aliases],
        ['한 줄 설명', preview.short_description],
        ['관리자 메모', place.review_note],
    ].filter(([, value]) => value?.trim());

    return <section aria-label="신규 장소 초안 미리보기" className="grid gap-4 rounded-xl border border-line bg-bg/50 p-3 sm:p-4">
        <div className="flex items-center gap-3">
            <PlaceMarker icon={marker.category} color={marker.color} />
            <h3 className="font-semibold">신규 장소 초안 미리보기</h3>
        </div>
        {position && <PlacePositionMap position={position} icon={marker} label="초안 위치 지도" />}
        <dl className="grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
            {facts.map(([label, value]) => <div key={label} className="min-w-0">
                <dt className="font-semibold">{label}</dt>
                <dd className="wrap-anywhere whitespace-pre-line text-muted">{value}</dd>
            </div>)}
        </dl>
        <CatalogPlaceDetail place={preview} images={images} />
    </section>;
}
