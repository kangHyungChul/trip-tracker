import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

export function useCatalogManagementScreen(input: RefObject<HTMLInputElement | null>) {
    const [editorId, setEditorId] = useState<string | null>(null);
    const opener = useRef<HTMLElement | null>(null);

    useLayoutEffect(() => {
        if (editorId !== null) {
            input.current?.focus();
        } else if (opener.current?.isConnected) {
            opener.current.focus();
            opener.current = null;
        }
    }, [editorId, input]);

    return {
        editorId,
        openEditor(id: string, trigger: HTMLElement) {
            opener.current = trigger;
            setEditorId(id);
        },
        closeEditor() { setEditorId(null); },
    };
}
