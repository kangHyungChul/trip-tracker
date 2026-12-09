import { catalogDetailText, catalogMenu, catalogMenuPhoto, categoryPlaceFields, formatCatalogMenuPrice, hasCatalogMenu, isCatalogMenuPhotoPath } from '../lib/catalogDetails';
import { catalogPlaceMapsUrl, type CatalogPlace } from '../lib/placeCatalog';
import { Globe, MapPin } from 'lucide-react';
import { safeURL } from '../lib/links';
import type { ReactNode } from 'react';
import { CatalogImageGallery, useSignedImageUrls } from './CatalogImageGallery';
import type { CatalogImage } from '../lib/catalogImages';

/** 장소 상세의 바로가기 버튼 모양 (지도 열기·공식 사이트·저장) */
export const PLACE_ACTION = 'flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border border-line bg-paper px-1 py-2 text-xs font-semibold text-ink hover:bg-bg disabled:opacity-50';

export function PlaceShortDescription({ text }: { text?: string }) {
    const summary = text?.trim();
    return summary ? <p className="line-clamp-2 min-w-0 wrap-anywhere text-sm leading-snug text-muted" title={summary}>{summary}</p> : null;
}

function catalogFacts(place: CatalogPlace, embedded: boolean, hideAddress = false) {
    return ([
        ['소개', place.description],
        ['주소', embedded || hideAddress ? '' : place.address],
        ['영업 정보', embedded ? '' : place.hours],
        ...categoryPlaceFields(place.category).map(([key, label]) => [label, catalogDetailText(place.category_details, key)] as const),
    ] as const).filter(([, value]) => value?.trim());
}

export function hasEmbeddedCatalogDetails(place: CatalogPlace) {
    return catalogFacts(place, true).length > 0 || (hasCatalogMenu(place.category) && catalogMenu(place.category_details).length > 0);
}

/** embedded: 주소·영업·바로가기가 상세 패널에 이미 표시됩니다. */
export function CatalogPlaceDetail({ place, actions, images, currency, hideImages = false, embedded = false, hideAddress = false }: {
    place: CatalogPlace; actions?: ReactNode; images?: readonly CatalogImage[]; currency?: string; hideImages?: boolean; embedded?: boolean; hideAddress?: boolean;
}) {
    const website = safeURL(place.website);
    return <>
    {!hideImages && <CatalogImageGallery name={place.name} images={images ?? place.image_paths?.map(path => ({ path })) ?? []} />}
    <dl className="grid gap-4 text-sm">
        {catalogFacts(place, embedded, hideAddress).map(([label, value]) => (
            <div key={label}>
                <dt className="mb-1 font-semibold">{label}</dt>
                <dd className="whitespace-pre-line break-words text-muted">{value}</dd>
            </div>
        ))}
    </dl>
    {hasCatalogMenu(place.category) && <PlaceMenu details={place.category_details} currency={currency} />}
        {/* 아이콘 위·글자 아래의 같은 폭 버튼 한 줄 (휴대폰에서도 줄바꿈 없이) */}
        {!embedded && <div className="grid min-w-0 grid-flow-col auto-cols-fr gap-2 sm:w-fit sm:max-w-full sm:auto-cols-[minmax(0,7.5rem)]">
            <a className={PLACE_ACTION} target="_blank" rel="noopener noreferrer"
                href={catalogPlaceMapsUrl(place)}>
                <MapPin className="size-5" aria-hidden="true" />지도 열기<span className="sr-only"> (새 창)</span>
            </a>
            {website && <a className={PLACE_ACTION} target="_blank" rel="noopener noreferrer" href={website}>
                <Globe className="size-5" aria-hidden="true" />공식 사이트<span className="sr-only"> (새 창)</span>
            </a>}
            {actions}
        </div>}
    </>;
}

function PlaceMenu({ details, currency }: { details: CatalogPlace['category_details']; currency?: string }) {
    const items = catalogMenu(details);
    const urls = useSignedImageUrls(items.flatMap(item => isCatalogMenuPhotoPath(item.photoPath) ? [{ path: item.photoPath }] : []));
    if (!items.length) return null;
    return <section aria-label="메뉴" className="grid gap-3">
        <h3 className="font-semibold">메뉴</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
            {items.map((item, index) => {
                const photo = item.photoPath ? urls?.[item.photoPath] : catalogMenuPhoto(item.photo);
                return <li key={index} className="flex min-w-0 items-center gap-3 rounded-lg border border-line p-2.5">
                    {photo && <img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-md object-cover" />}
                    <div className="min-w-0 break-words text-sm">
                        <p className="font-semibold">{item.name}{item.featured === true && <span className="ml-2 rounded bg-primary-soft px-1.5 py-0.5 text-xs text-primary-ink">대표 메뉴</span>}</p>
                        {item.price && <p className="text-muted">{formatCatalogMenuPrice(item.price, currency)}</p>}
                    </div>
                </li>;
            })}
        </ul>
    </section>;
}
