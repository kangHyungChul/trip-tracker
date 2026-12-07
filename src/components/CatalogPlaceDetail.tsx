import { catalogDetailText, catalogMenu, catalogMenuPhoto, categoryPlaceFields, hasCatalogMenu } from '../lib/catalogDetails';
import type { CatalogPlace } from '../lib/placeCatalog';
import { gmaps } from '../lib/links';
import { ExternalLink, SourceLink } from './common';
import type { ReactNode } from 'react';
import { CatalogImageGallery } from './CatalogImageGallery';
import type { CatalogImage } from '../lib/catalogImages';

export function CatalogPlaceDetail({ place, actions, images, hideImages = false }: {
    place: CatalogPlace; actions?: ReactNode; images?: readonly CatalogImage[]; hideImages?: boolean;
}) {
    return <>
    {!hideImages && <CatalogImageGallery name={place.name} images={images ?? place.image_paths?.map(path => ({ path })) ?? []} />}
    <dl className="grid gap-4 text-sm">
        {([
            ['소개', place.description],
            ['주소', place.address],
            ['영업 정보', place.hours],
            ...categoryPlaceFields(place.category).map(([key, label]) => [label, catalogDetailText(place.category_details, key)] as const),
        ] as const).filter(([, value]) => value).map(([label, value]) => (
            <div key={label}>
                <dt className="mb-1 font-semibold">{label}</dt>
                <dd className="whitespace-pre-line break-words text-muted">{value}</dd>
            </div>
        ))}
    </dl>
    {hasCatalogMenu(place.category) && <PlaceMenu details={place.category_details} />}
        <div className="flex flex-wrap gap-2">
            <ExternalLink className="btn btn-outline" href={gmaps(place.lat !== null && place.lng !== null ? `${place.lat},${place.lng}` : place.local_name || place.name)}>지도 열기</ExternalLink>
            <SourceLink className="btn btn-outline" url={place.website} label="공식 사이트" />
            {actions}
        </div>
    </>;
}

function PlaceMenu({ details }: { details: CatalogPlace['category_details'] }) {
    const items = catalogMenu(details);
    if (!items.length) return null;
    return <section aria-label="메뉴" className="grid gap-3">
        <h3 className="font-semibold">메뉴</h3>
        <ul className="grid gap-2 sm:grid-cols-2">
            {items.map((item, index) => {
                const photo = catalogMenuPhoto(item.photo);
                return <li key={index} className="flex min-w-0 items-center gap-3 rounded-lg border border-line p-2.5">
                    {photo && <img src={photo} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-16 shrink-0 rounded-md object-cover" />}
                    <div className="min-w-0 break-words text-sm">
                        <p className="font-semibold">{item.name}{item.featured === true && <span className="ml-2 rounded bg-primary-soft px-1.5 py-0.5 text-xs text-primary-ink">대표 메뉴</span>}</p>
                        {item.price && <p className="text-muted">{item.price}</p>}
                    </div>
                </li>;
            })}
        </ul>
    </section>;
}
