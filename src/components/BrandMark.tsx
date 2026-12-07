import { PRIMARY_COLOR } from './mapPresentation';

/** 서비스 표식: 출발 역(빈 사각형)에서 도착 역(채운 사각형)까지 꺾여 이어지는 노선. 파비콘·앱 아이콘과 같은 도형입니다. */
export function BrandMark({ className = 'size-8' }: { className?: string }) {
    return <svg viewBox="0 0 64 64" aria-hidden="true" className={className}>
        <rect width="64" height="64" rx="15" fill={PRIMARY_COLOR} />
        <path d="M24 42h4a5 5 0 0 0 5-5V27a5 5 0 0 1 5-5h2" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="10" y="34" width="16" height="16" rx="4.5" fill={PRIMARY_COLOR} stroke="#fff" strokeWidth="4" />
        <rect x="38" y="14" width="16" height="16" rx="4.5" fill="#fff" />
    </svg>;
}
