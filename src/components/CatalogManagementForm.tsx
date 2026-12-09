import type { FormEvent, ReactNode } from 'react';
import { ModalFooter } from './Modal';

export function CatalogManagementForm({ children, busy, error, submitLabel, valid, onCancel, onSubmit }: {
    children: ReactNode;
    busy: boolean;
    error: string;
    submitLabel: string;
    valid: boolean;
    onCancel: () => void;
    onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
    return <form onSubmit={onSubmit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 p-4 sm:p-6">
            {children}
            {error && <p role="alert" className="wrap-anywhere text-sm text-danger">{error}</p>}
        </fieldset>
        <ModalFooter>
            <button type="button" className="btn btn-outline min-h-11" disabled={busy} onClick={onCancel}>취소</button>
            <button type="submit" className="btn btn-primary min-h-11" disabled={busy || !valid}>{busy ? '저장 중…' : submitLabel}</button>
        </ModalFooter>
    </form>;
}
