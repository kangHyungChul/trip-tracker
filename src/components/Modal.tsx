// 네이티브 <dialog> 요소를 React 상태(open)로 제어하는 공통 모달.
// showModal() 을 써야 배경 클릭 차단·포커스 가두기·Esc 닫기가 브라우저 기본 동작으로 처리됩니다.

import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { dirtyEditors } from '../hooks/useHashRoute';
import { useConfirm } from '../hooks/useConfirm';

interface ModalProps {
    open: boolean;
    /** Esc 키·닫기 버튼 등으로 닫힐 때 호출됩니다. 부모는 여기서 open 을 false 로 바꿔야 합니다. */
    onClose: () => void;
    onCancel?: () => void;
    /** 편집 폼의 변경사항을 닫기·뒤로가기 전에 확인합니다. */
    guardEdits?: boolean;
    children: ReactNode;
    /** 모달 제목 요소의 id (화면 낭독기용) */
    labelledBy?: string;
    /** 지도와 목록을 함께 보여줄 때는 wide를 사용합니다. */
    size?: 'default' | 'small' | 'wide';
    /** 본문이 자체 스크롤 영역을 제공하는 화면에 사용합니다. */
    scroll?: 'content' | 'body';
}

const modalWidths = { default: 'max-w-[680px]', small: 'max-w-[420px]', wide: 'max-w-[1000px]' };

export function Modal({ open, onClose, onCancel, guardEdits, children, labelledBy, size = 'default', scroll = 'content' }: ModalProps) {
    const ref = useRef<HTMLDialogElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    const editToken = useRef({});
    const confirm = useConfirm();
    useLayoutEffect(() => {
        const token = editToken.current;
        return () => { dirtyEditors.delete(token); };
    }, [open]);

    async function allowClose() {
        if (!dirtyEditors.has(editToken.current)) return true;
        if (!await confirm({ title: '저장하지 않은 변경사항을 버릴까요?', cancelLabel: '계속 편집',
            confirmLabel: '변경사항 버리기', danger: true })) return false;
        dirtyEditors.delete(editToken.current);
        return true;
    }

    useLayoutEffect(() => {
        const dialog = ref.current;
        return () => {
            if (!dialog?.open) return;
            const target = opener.current;
            dialog.close();
            // Conditional dialogs can leave focus on the body after removal.
            requestAnimationFrame(() => {
                if (document.activeElement === document.body && !document.querySelector('dialog[open]') && target?.isConnected) {
                    target.focus({ preventScroll: true });
                }
            });
        };
    }, []);

    // open 값과 실제 dialog 열림 상태를 맞춥니다.
    useEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        if (open && !dialog.open) {
            opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            dialog.showModal();
            // 브라우저는 첫 버튼(대개 닫기 X)에 포커스를 줘서 열자마자 초점 테두리가 보입니다.
            // data-autofocus 칸이 있으면 그곳, 없으면 창 자체에 포커스를 둡니다. (Tab 을 누르면 첫 버튼부터 이동)
            (dialog.querySelector<HTMLElement>('[data-autofocus]') ?? dialog).focus({ preventScroll: true });
        } else if (!open && dialog.open) dialog.close();
    }, [open]);

    return (
        <dialog
            ref={ref}
            // Esc 키로 닫으면 브라우저가 close 이벤트를 보냅니다. 부모 상태도 닫힘으로 맞춥니다.
            onClose={event => { if (open && !event.currentTarget.open) onClose(); }}
            onCancel={onCancel || guardEdits ? event => {
                event.preventDefault();
                if (onCancel) onCancel();
                else void allowClose().then(allowed => { if (allowed) onClose(); });
            } : undefined}
            onChangeCapture={guardEdits ? event => {
                if (event.target instanceof Element && event.target.closest('form')) dirtyEditors.add(editToken.current);
            } : undefined}
            onClickCapture={guardEdits ? event => {
                if (!(event.target instanceof Element) || !dirtyEditors.has(editToken.current)) return;
                const button = event.target.closest<HTMLButtonElement>('button');
                if (!button || (!button.hasAttribute('data-modal-dismiss') && button.textContent?.trim() !== '취소')) return;
                event.preventDefault();
                event.stopPropagation();
                void allowClose().then(allowed => { if (allowed) onClose(); });
            } : undefined}
            aria-labelledby={labelledBy}
            tabIndex={-1}
            className={`outline-none max-h-[calc(100dvh-2rem)] w-[calc(100%-28px)] overflow-hidden ${modalWidths[size]} rounded-2xl border border-line bg-paper p-0 text-ink shadow-pop backdrop:bg-[#1c202466]`}
        >
            {/* 닫혀 있을 때는 내용을 렌더링하지 않아, 다시 열 때마다 폼 상태가 새로 초기화됩니다. */}
            {open && <div className={`max-h-[calc(100dvh-2rem-2px)] overscroll-contain ${scroll === 'body' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
                {children}
            </div>}
        </dialog>
    );
}

/** 모달 상단 제목 영역 (작은 머리말 + 제목 + X 닫기 버튼) */
/** 모달 머리: [아이콘] 제목/부제 ··· 닫기. 장소 아이콘은 제목 왼쪽에 세로 가운데로 둡니다. */
export function ModalHead({ id, icon, subtitle, title, onClose, backTo }: {
    id?: string; icon?: ReactNode; subtitle?: ReactNode; title: string; onClose: () => void; backTo?: string;
}) {
    return (
        <div className="grid gap-1 border-b border-line px-6 py-4 max-phone:px-4">
            {backTo && <button type="button" data-modal-dismiss="" onClick={onClose} className="-ml-2 -mt-2 flex min-h-11 items-center gap-2 justify-self-start rounded-lg px-2 text-sm font-semibold text-primary-ink hover:bg-primary-soft">
                <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />{backTo}
            </button>}
            <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                    {icon}
                    <div className="min-w-0">
                        <h2 id={id} className="m-0 wrap-anywhere text-lg font-bold">
                            {title}
                        </h2>
                        {subtitle && <div className="mt-0.5 text-sm text-muted">{subtitle}</div>}
                    </div>
                </div>

                {!backTo && <button type="button" data-modal-dismiss="" onClick={onClose} aria-label="닫기" className="icon-btn -mr-2">
                    <X className="size-5" />
                </button>}
            </div>
        </div>
    );
}

/** 모달 하단 버튼 영역. 내용이 길어 스크롤돼도 아래에 붙어 있습니다. */
export function ModalFooter({ children }: { children: ReactNode }) {
    return (
        <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-paper px-6 py-4 max-phone:px-4">{children}</div>
    );
}
