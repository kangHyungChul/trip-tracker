export type MapVariant = 'card' | 'fill' | 'panel';

/** 브랜드 주색 (index.css --color-primary 와 같은 값). 지도 도형·SVG 처럼 CSS 변수를 못 쓰는 곳에서 사용 */
export const PRIMARY_COLOR = '#5b5bd6';

export const MAP_ICON_BUTTON = 'grid size-10 shrink-0 place-items-center rounded-lg border border-line bg-paper text-ink shadow-pop hover:bg-bg';
export const ROUTE_COLORS = [
    { name: '자홍색', value: '#c026d3' },
    { name: '선홍색', value: '#e11d48' },
    { name: '보라색', value: '#6d28d9' },
    { name: '남색', value: '#172554' },
] as const;

