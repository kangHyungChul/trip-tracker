export function CatalogIdentifierField({ existingId, value, onChange, parentId, placeholder, reserveOther }: {
    existingId: string;
    value: string;
    onChange: (value: string) => void;
    parentId?: string;
    placeholder: string;
    reserveOther?: boolean;
}) {
    if (existingId) return <div className="grid gap-1">
        <span className="text-sm font-semibold">ID</span>
        <code className="select-all wrap-anywhere rounded-lg bg-bg px-3 py-2 text-sm text-muted">{existingId}</code>
    </div>;
    return <label className="place-field-label">
        ID
        <input className="place-field min-h-11" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            required maxLength={64} placeholder={`예시: ${placeholder}`} value={value} onChange={event => onChange(event.target.value)} />
        <span className="text-xs font-normal text-muted">영문 소문자·숫자·하이픈, 최대 64자. 저장 후 고정됩니다.
            {reserveOther && ' other는 예약된 값입니다.'}</span>
        {parentId && <span className="wrap-anywhere text-xs font-normal text-muted">{value.trim() ? '저장될 ID' : '저장될 ID 예시'} · <code>{parentId}:{value.trim() || placeholder}</code></span>}
    </label>;
}
