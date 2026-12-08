// 관리자 장소 데이터: 초안·공개본을 불러오고 저장·공개·공개 중단·삭제·가져오기를 처리합니다.
// 화면 상태(선택·편집 창·알림)는 CatalogAdmin 이 맡고, 여기서는 서버와 목록 상태만 다룹니다.

import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { loadCatalogAdmin, publishCatalogDraft, readPublishedPlace, saveCatalogDraft, trashCatalogPlace, unpublishCatalogPlace, updateCatalogDraftCoordinates } from '../lib/catalogAdmin';
import type { LatLng } from '../lib/coordinates';
import { catalogPublication } from '../lib/catalogPublication';
import { errorMessage } from '../lib/errors';
import type { CatalogPlace, PlaceDraft } from '../lib/placeCatalog';
import { catalogImagePaths, removeCatalogImages } from '../lib/catalogImages';

const byName = (a: PlaceDraft, b: PlaceDraft) => a.name.localeCompare(b.name, 'ko');

export function useCatalogAdminData({ onLoadError }: { onLoadError: (message: string) => void }) {
    const [allDrafts, setDrafts] = useState<PlaceDraft[]>([]);
    const drafts = useMemo(() => allDrafts.filter(item => !item.trashed_at), [allDrafts]);
    const trashed = useMemo(() => allDrafts.filter(item => item.trashed_at && !item.merged_into), [allDrafts]);
    const merged = useMemo(() => allDrafts.filter(item => item.merged_into), [allDrafts]);
    const [published, setPublished] = useState<CatalogPlace[]>([]);
    const [loading, setLoading] = useState(true);
    const reportLoadError = useEffectEvent(onLoadError);
    const pendingImageRemovals = useRef(new Map<string, Set<string>>());

    useEffect(() => {
        let active = true;
        void loadCatalogAdmin().then(result => {
            if (!active) return;
            setDrafts(result.drafts);
            setPublished(result.published);
        }).catch(problem => {
            if (active) reportLoadError(errorMessage(problem, '장소 목록을 불러오지 못했습니다.'));
        }).finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    /** 장소별 공개 상태 (초안만 / 공개됨 / 공개 후 변경 대기) */
    const publications = useMemo(() => {
        const live = new Map(published.map(item => [item.id, item]));
        return new Map(drafts.map(item => [item.id, catalogPublication(item, live.get(item.id))]));
    }, [drafts, published]);
    const counts = { all: drafts.length, draft: 0, published: 0, pending: 0 };
    for (const state of publications.values()) counts[state] += 1;

    /**
     * 초안을 저장하고, publish 면 이어서 공개합니다.
     * 초안 저장이 끝나면 onDraftSaved 를 먼저 부릅니다. (공개가 실패해도 새 장소가 저장된 ID 로 이어서 편집되도록)
     * 실패하면 어느 단계까지 됐는지 알려 주는 문구로 throw 합니다.
     */
    async function save(input: PlaceDraft, publish: boolean, onDraftSaved: (draft: PlaceDraft) => void) {
        let draftSaved = false;
        let publishCompleted = false;
        let working: PlaceDraft;
        const previousDraft = allDrafts.find(item => item.id === input.id);
        const previousLive = published.find(item => item.id === input.id);
        let currentLive = previousLive;
        try {
            working = await saveCatalogDraft(input);
            draftSaved = true;
            const paths = pendingImageRemovals.current.get(input.id) ?? new Set<string>();
            const retained = new Set([...catalogImagePaths(working), ...catalogImagePaths(previousLive)]);
            for (const path of catalogImagePaths(previousDraft)) {
                if (!retained.has(path)) paths.add(path);
            }
            if (paths.size) pendingImageRemovals.current.set(input.id, paths);
            setDrafts(items => [...items.filter(item => item.id !== working.id), working].sort(byName));
            onDraftSaved(working);
            if (publish) {
                await publishCatalogDraft(input.id);
                publishCompleted = true;
                const live = await readPublishedPlace(input.id);
                currentLive = live;
                setPublished(items => [...items.filter(item => item.id !== input.id), live]);
            }
        } catch (problem) {
            throw new Error(publishCompleted ? '공개는 완료됐지만 현재 공개 내용을 확인하지 못했습니다. 화면을 새로고침해 확인해 주세요.'
                : draftSaved ? '초안은 저장됐지만 공개하지 못했습니다. ' + errorMessage(problem, '다시 시도해 주세요.')
                    : errorMessage(problem, '장소를 저장하지 못했습니다.'), { cause: problem });
        }
        await cleanImages(input.id, catalogImagePaths(previousLive),
            [...catalogImagePaths(working), ...catalogImagePaths(currentLive)]);
    }

    async function cleanImages(id: string, previousPaths: string[], retainedPaths: string[]) {
        const retained = new Set(retainedPaths);
        const pending = new Set([
            ...(pendingImageRemovals.current.get(id) ?? []),
            ...previousPaths,
        ].filter(path => !retained.has(path)));
        pendingImageRemovals.current.set(id, pending);
        try {
            await removeCatalogImages([...pending]);
            pendingImageRemovals.current.delete(id);
        } catch (problem) {
            throw new Error('사진 목록은 반영됐지만 저장소 파일을 삭제하지 못했습니다. 이 화면에서 저장을 다시 시도해 주세요.', { cause: problem });
        }
    }

    /** 공개 목록에서만 내립니다. (초안은 보관) */
    async function unpublish(id: string) {
        await unpublishCatalogPlace(id);
        setPublished(items => items.filter(item => item.id !== id));
        await cleanImages(id, catalogImagePaths(published.find(item => item.id === id)),
            catalogImagePaths(allDrafts.find(item => item.id === id)));
    }

    async function reload() {
        const result = await loadCatalogAdmin();
        setDrafts(result.drafts);
        setPublished(result.published);
    }

    async function remove(id: string) {
        await trashCatalogPlace(id);
        await reload();
    }

    async function correctCoordinates(place: PlaceDraft, point: LatLng) {
        const { draft, published: live } = await updateCatalogDraftCoordinates(place, point);
        setDrafts(items => items.map(item => item.id === draft.id ? draft : item));
        setPublished(items => live
            ? [...items.filter(item => item.id !== draft.id), live]
            : items.filter(item => item.id !== draft.id));
    }

    return { drafts, published, trashed, merged, reload, loading, publications, counts, save, unpublish, remove, correctCoordinates };
}
