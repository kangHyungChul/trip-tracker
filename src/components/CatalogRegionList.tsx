import type { ReactNode } from 'react';

export function CatalogRegionList<T>({ groups, className, renderPlace }: {
    groups: readonly { key: string; label: string; places: readonly T[] }[];
    className: string;
    renderPlace: (place: T) => ReactNode;
}) {
    return <ul className={'divide-y divide-line ' + className}>
        {groups.map(group => <li key={group.key}>
            <h3 className="sticky top-0 z-10 border-b border-line bg-bg px-3 py-2 text-xs font-semibold text-muted">
                {group.label} <span className="tabular-nums">· {group.places.length}</span>
            </h3>
            <ul className="divide-y divide-line">{group.places.map(renderPlace)}</ul>
        </li>)}
    </ul>;
}
