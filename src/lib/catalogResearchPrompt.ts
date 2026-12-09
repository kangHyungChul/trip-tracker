import type { Region } from './catalogRegions';
import type { CatalogCategoryGroup } from './placeCategories';
import { catalogExportTrip } from './catalogExport';

export function catalogResearchPrompt({ region, area, categories, priority, conditions }: {
    region: Region;
    area: string;
    categories: readonly CatalogCategoryGroup[];
    priority: string;
    conditions: string;
}) {
    const sampleCategory = categories.find(category => category.key === 'restaurant') ?? categories[0];
    if (!sampleCategory) return '';
    const areas = area ? region.areas.filter(item => item.key === area) : region.areas;
    const areaList = areas.length ? areas.map(item => '- ' + item.label + ' = ' + region.key + ':' + item.key).join('\n') : '- 등록된 소지역 없음';
    const categoryList = categories.map(item => '- ' + item.label + ' = ' + item.key).join('\n');
    const areaId = areas[0] ? region.key + ':' + areas[0].key : null;
    const sampleId = '00000000-0000-4000-8000-000000000002';
    const exported = catalogExportTrip([{
        id: sampleId,
        name: '<한국어 장소명>',
        local_name: '<현지어 장소명>',
        address: '<확인한 현지 주소>',
        aliases: '',
        region_id: region.key,
        area_id: areaId,
        category: sampleCategory.key,
        google_maps_url: 'https://www.google.com/maps/search/?api=1&query=example',
        lat: 41.773,
        lng: 140.726,
        icon_color: '#000000',
        description: '<장소 소개와 확인한 방문 정보>',
        hours: '<영업시간과 휴무>',
        website: 'https://example.com/',
        review_note: '',
        category_details: {
            menuItems: [{ name: '<대표 메뉴 또는 상품>', price: '', photo: '', featured: true }],
            price: '<가격 또는 예산>',
        },
        short_description: '<방문할 이유를 담은 한 줄 설명>',
    }]);
    const sample = {
        ...exported,
        id: '00000000-0000-4000-8000-000000000001',
        title: region.label + ' 장소 목록',
        currency: 'KRW',
        candidates: exported.candidates.map(candidate => ({ ...candidate, id: sampleId, catalogPlaceId: undefined })),
    };
    const sampleCandidate = sample.candidates[0];
    const fieldGuide = Object.entries({
        name: '한국어 장소명과 지점명을 적으세요.',
        localQuery: '현지어 공식 명칭 또는 정확한 검색어를 적으세요.',
        query: '현지어 상호와 실제 주소를 적으세요.',
        googleMapsUrl: '해당 지점 링크 또는 현지어 상호와 주소가 담긴 Google 지도 검색 링크를 사용하세요.',
        kind: '관리자 가져오기에서 공개 소개가 됩니다. 방문 결정에 중요한 메뉴·상품·가격·접근 정보를 간단히 담으세요.',
        hours: '확인된 영업시간·휴무·라스트오더를 적으세요.',
        source: '장소 정보를 확인한 대표 출처 URL을 적으세요.',
        menu: '대표 메뉴 또는 주력 상품을 적으세요.',
        budget: '무엇의 가격인지와 확인한 현지 통화를 함께 적으세요.',
        parking: '확인된 경우 주차 위치와 유·무료 여부를 적으세요.',
        short_description: '방문할 이유를 한국어로 구체적으로 적고 줄바꿈 없이 100자 이내로 작성하세요.',
    }).flatMap(([key, help]) => sampleCandidate[key as keyof typeof sampleCandidate] === undefined ? [] : ['- ' + key + ' = ' + help]);

    return [
        '# 여행 장소 조사 및 Trip Tracker JSON 생성',
        '',
        '지정한 지역의 여행 장소를 조사해 방문할 이유가 분명한 후보를 골라 주세요. 결과는 아래 Trip Tracker v' + sample.version + ' 형식으로 제공하세요.',
        '',
        '## 1. 조사 입력값',
        '- 조사지역 = ' + region.label + (area && areas[0] ? ' / ' + areas[0].label : ''),
        '- 대지역 ID = ' + region.key,
        '- 조사 우선순위 = ' + (priority.trim() || '전체'),
        '- 여행 시기·이동수단 등 = ' + (conditions.trim() || '지정 없음'),
        '',
        '소지역 이름 = area_id',
        areaList,
        '',
        '카테고리 이름 = category',
        categoryList,
        '',
        '제공된 지역과 ID는 다시 묻지 마세요. 우선순위가 전체이면 등록된 카테고리를 골고루 조사하세요. “위주”는 우선순위, “만”은 조사 범위로 적용하세요. 여행 시기와 이동수단이 주어지면 반영하세요.',
        '',
        '## 2. 조사 및 검증',
        '- 한국어와 현지어로 검색하고 공식 관광 안내, 운영자 홈페이지·공지, 현지 블로그, 여행 사이트와 최근 방문 후기를 확인하세요.',
        '- 운영 여부, 지점명, 주소, 휴무는 최근 공식 공지를 우선하세요. 후기에서는 대표 메뉴·상품, 대기, 가격, 접근성을 확인하세요.',
        '- 같은 브랜드는 본점, 접근성, 지점 한정 상품처럼 각각 들를 이유가 있을 때만 여러 지점을 포함하세요.',
        '- 웹 검색을 사용할 수 없다면 검증한 것처럼 작성하지 말고 제공된 출처에서 확인 가능한 범위를 알려 주세요.',
        '',
        '## 3. 선별 및 분류',
        '- 대표 명소와 함께 지역 특색이 뚜렷하거나 동선에 넣기 좋은 식당, 카페, 매장, 체험 등도 찾으세요. 개수는 미리 제한하지 마세요.',
        '- 폐업·장기 휴업이 확인되었거나 운영 정보가 상충해 확인하기 어려운 곳은 제외 또는 보류하세요. 방문 시기를 받았다면 해당 기간의 휴장과 계절 운영을 확인하세요.',
        '- 제공된 조사 범위만 포함하세요. 모든 후보에 위 대지역 ID를 사용하고, 주소와 방문 동선을 기준으로 제공된 소지역 중 하나를 배정하세요.',
        '- 소지역 목록이 비어 있으면 area_id에 null을 사용하세요. 목록은 있으나 적절한 ID를 확인하기 어려우면 후보를 보류하세요.',
        '- category에는 위에 나열된 ID 중 하나만 넣으세요. 카테고리명·지역명을 ID 대신 사용하거나 새 ID를 만들지 마세요.',
        '- 기존 카탈로그와 대조하거나 병합하는 작업은 하지 마세요.',
        '',
        '## 4. Trip Tracker v' + sample.version + ' JSON 샘플',
        '아래 샘플의 장소 정보와 좌표, UUID, 예시 링크를 실제 값으로 바꾸고 candidates에 장소를 하나씩 담으세요.',
        '```json',
        JSON.stringify(sample, null, 2),
        '```',
        '',
        '- 최상위 id와 후보별 id는 서로 다른 새 UUID입니다. 신규 장소에는 catalogPlaceId 또는 catalog- 접두사를 넣지 마세요. days는 빈 배열을 유지하세요.',
        '- 좌표는 검증한 숫자로 적으세요. 건물 공용 핀을 사용했다면 kind나 notes에 명시하고, 위치를 확인할 수 없으면 보류하세요.',
        ...fieldGuide,
        '- notes에는 보조 출처와 공통 안내를 담으세요. 보조 링크는 “장소명 — URL”로 적으세요.',
        '- 확인하지 못한 선택 정보는 빈 문자열로 두고 추정한 영업시간이나 가격을 채우지 마세요.',
        '',
        '## 5. 최종 출력',
        '1. 조사 범위, 전체 후보 수, 분류별 개수와 대표 장소를 요약하세요.',
        '2. JSON이 파싱되는지, 필드의 자료형·UUID·지역 및 카테고리 ID·좌표·한 줄 설명 길이를 검증하세요.',
        '3. 완전한 JSON 파일을 제공하세요. 파일 제공이 불가능하면 JSON 코드 블록으로 출력하세요.',
        '4. 보류한 주요 후보와 이유는 JSON 밖에 적으세요.',
    ].join('\n');
}
