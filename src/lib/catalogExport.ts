import { downloadBlob, downloadText } from './backup';
import { publicationLabels, type CatalogPublication } from './catalogPublication';
import { createCatalogCandidate, type PlaceDraft } from './placeCatalog';
import { placeCategoryLabel } from './placeCategories';
import { createTrip } from './trip';
import { CATALOG_BACKUP_FORMAT } from './catalogDataImport';
import type { CatalogPlace } from './placeCatalog';

export function catalogExportTrip(places: readonly PlaceDraft[]) {
    const trip = createTrip('장소 목록');
    return {
        ...trip,
        candidates: places.map(place => ({ ...createCatalogCandidate(trip, place), catalogIcon: place.icon ?? undefined })),
    };
}

const exportName = () => 'trip-tracker-places-' + new Date().toISOString().slice(0, 10);

export function downloadCatalogJson(places: readonly PlaceDraft[]) {
    downloadText(exportName() + '.json', JSON.stringify(catalogExportTrip(places), null, 4));
}

export function downloadCatalogBackup(drafts: readonly PlaceDraft[], published: readonly CatalogPlace[]) {
    const byId = new Map(published.map(place => [place.id, place]));
    const backup = {
        format: CATALOG_BACKUP_FORMAT,
        version: 1,
        exportedAt: new Date().toISOString(),
        places: drafts.map(draft => ({ draft, published: byId.get(draft.id) ?? null })),
    };
    downloadText(exportName() + '-backup.json', JSON.stringify(backup, null, 2));
}

export async function catalogExcelBlob(
    groups: readonly { label: string; places: PlaceDraft[] }[],
    publications: ReadonlyMap<string, CatalogPublication>,
) {
    const { default: writeExcelFile } = await import('write-excel-file/universal-single-thread');
    const headers = ['장소명', '현지어 이름', '카테고리', '지역', '공개 상태', '주소', '위도', '경도',
        '검색 별칭', '영업시간', '웹사이트', '설명', '아이콘', '아이콘 색상', '카테고리 상세', '이미지 경로', '관리자 메모', '장소 ID'];
    const rows = groups.flatMap(group => group.places.map(place => [
        place.name, place.local_name, placeCategoryLabel(place.category), group.label,
        publicationLabels[publications.get(place.id) ?? 'draft'], place.address, place.lat, place.lng,
        place.aliases, place.hours, place.website, place.description, place.icon, place.icon_color,
        JSON.stringify(place.category_details ?? {}), place.image_paths?.join('\n'), place.review_note, place.id,
    ].map(value => value == null ? null : { value })));
    return writeExcelFile([
        headers.map(value => ({ value, fontWeight: 'bold' as const, backgroundColor: '#E9EDF5' })),
        ...rows,
    ]).toBlob();
}

export async function downloadCatalogExcel(...args: Parameters<typeof catalogExcelBlob>) {
    downloadBlob(exportName() + '.xlsx', await catalogExcelBlob(...args));
}
