import { isLatLng } from '../lib/coordinates';
import type { CatalogImportEntry } from '../lib/catalogDataImport';
import { catalogRegionOf, type Region } from '../lib/catalogRegions';
import { catalogPlaceMarker, type CatalogPlace } from '../lib/placeCatalog';
import { CatalogPlaceDetail } from './CatalogPlaceDetail';
import { PlaceMarker } from './PlaceMarker';
import { PlacePositionMap } from './PlacePositionMap';
import type { CatalogImage } from '../lib/catalogImages';

export function CatalogImportPreview({ id, place, regions, images, regionNote, edited, onEdit }: {
    id: string;
    place: CatalogImportEntry['place'];
    regions: readonly Region[];
    images?: readonly CatalogImage[];
    regionNote?: string;
    edited?: boolean;
    onEdit?: () => void;
}) {
    const preview: CatalogPlace = {
        local_name: '', aliases: '', address: '', description: '', hours: '', website: '',
        lat: null, lng: null, ...place, id,
    };
    const marker = catalogPlaceMarker(preview);
    const position = isLatLng(preview) ? { lat: preview.lat, lng: preview.lng } : null;
    const facts = [
        ['현지어 이름', preview.local_name],
        ['등록할 지역', preview.region_id ? catalogRegionOf(preview, regions).label : '미분류 지역'],
        ['좌표', position ? `${position.lat}, ${position.lng}` : '좌표 없음'],
        ['검색 별칭', preview.aliases],
        ['관리자 메모', place.review_note],
    ].filter(([, value]) => value?.trim());

    return <section aria-label="신규 장소 초안 미리보기" className="grid gap-4 rounded-xl border border-line bg-bg/50 p-3 sm:p-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <PlaceMarker icon={marker.category} color={marker.color} />
            <h3 className="min-w-0 flex-1 wrap-anywhere font-semibold">신규 장소 초안 미리보기</h3>
            {onEdit && <button type="button" className="btn btn-outline ml-auto min-h-10 shrink-0" onClick={onEdit}>
                <Pencil className="size-4" aria-hidden="true" />초안 편집
            </button>}
        </div>
        {edited && <p role="status" className="text-xs text-primary-ink">편집한 내용 반영됨</p>}
        {preview.short_description?.trim() && <p className="wrap-anywhere text-sm text-muted">{preview.short_description}</p>}
        {position && <PlacePositionMap position={position} icon={marker} label="초안 위치 지도" />}
        <dl className="grid gap-x-5 gap-y-3 text-sm sm:grid-cols-2">
            {facts.map(([label, value]) => <div key={label} className="min-w-0">
                <dt className="font-semibold">{label}</dt>
                <dd className="wrap-anywhere whitespace-pre-line text-muted">{value}</dd>
                {label === '등록할 지역' && regionNote && <dd className="mt-1 text-xs text-muted">{regionNote}</dd>}
            </div>)}
        </dl>
        <CatalogPlaceDetail place={preview} images={images} />
    </section>;
}
import { Pencil } from 'lucide-react';
