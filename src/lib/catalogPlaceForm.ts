import type { PlaceDraft } from './placeCatalog';
import { isStopIcon } from './stopIcons';
import { isPlaceCategory, placeCategoryGroup } from './placeCategories';
import { categoryPlaceFields, hasCatalogMenu, readCatalogMenuForm, type CatalogDetails } from './catalogDetails';
import { parseCoordinateFields } from './coordinates';
import { iconColor } from './iconColors';
import { googleMapsLink } from './links';

export function readCatalogPlaceForm(data: FormData, id: string): PlaceDraft {
    const value = (key: string) => String(data.get(key) ?? '').trim();
    if (data.has('location_pending')) throw new Error('장소 정보를 가져온 뒤 다시 시도해 주세요.');
    const name = value('name');
    if (!name) throw new Error('장소 이름을 입력해 주세요.');
    const position = parseCoordinateFields(value('lat'), value('lng'));
    if (!position && (value('lat') || value('lng'))) throw new Error('올바른 위도와 경도를 입력해 주세요.');
    const category = value('category');
    if (!isPlaceCategory(category) || !placeCategoryGroup(category)) throw new Error('현재 등록된 카테고리를 선택해 주세요.');
    const categoryDetails: CatalogDetails = Object.fromEntries(categoryPlaceFields(category).flatMap(([key]) => {
        const detail = value('detail_' + key);
        return detail ? [[key, detail]] : [];
    }));
    if (hasCatalogMenu(category)) {
        const menu = readCatalogMenuForm(data);
        if (menu.length) categoryDetails.menuItems = menu;
    }
    const icon = value('icon');
    const region = value('catalog_region');
    const area = value('catalog_area');
    const mapsInput = value('google_maps_url');
    const shortDescription = value('short_description');
    if (shortDescription.length > 100 || /[\r\n]/.test(shortDescription)) throw new Error('한 줄 설명은 100자 이내로 입력해 주세요.');
    const mapsUrl = googleMapsLink(mapsInput);
    if (mapsInput && !mapsUrl) throw new Error('올바른 Google 지도 링크를 입력해 주세요.');
    return {
        icon: isStopIcon(icon) ? icon : null, icon_color: iconColor(value('icon_color')), category_details: categoryDetails,
        id, name, local_name: value('local_name'),
        region_id: region || null, area_id: region && area ? region + ':' + area : null,
        aliases: value('aliases'), category, address: value('address'),
        lat: position?.lat ?? null, lng: position?.lng ?? null,
        description: value('description'), hours: value('hours'), website: value('website'),
        google_maps_url: mapsUrl || null,
        short_description: shortDescription,
        review_note: value('review_note'),
    };
}
