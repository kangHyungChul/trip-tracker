import { useState, type FormEvent } from 'react';
import type { Stop, TravelMode } from '../types';
import type { LatLng } from '../lib/placeLookup';
import { isStopIcon } from '../lib/stopIcons';
import { placeCategoryLabel } from '../lib/placeCategories';
import { blankStop } from '../lib/trip';
import { ModalFooter, ModalHead } from './Modal';
import { PlaceRegistrationFields } from './PlaceRegistrationFields';

export function StopCreateForm({ bias, hasPrevious, onClose, onSave }: {
    bias?: LatLng | null;
    hasPrevious: boolean;
    onClose: () => void;
    onSave: (stop: Omit<Stop, 'id'>) => void;
}) {
    const [error, setError] = useState('');
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        if (fields.has('location_pending')) {
            setError('장소 정보를 가져온 뒤 다시 추가해 주세요.');
            return;
        }
        const value = (key: string) => String(fields.get(key) ?? '').trim();
        const name = value('name');
        const category = value('category');
        if (!name || !isStopIcon(category)) return;
        const lat = Number(value('lat'));
        const lng = Number(value('lng'));
        if (!value('lat') || !value('lng') || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
            setError('지도에서 위치를 선택하거나 Google 지도 링크로 위치를 가져와 주세요.');
            return;
        }
        const address = value('address');
        const mode = value('mode') as TravelMode;
        onSave({ ...blankStop(), title: name, query: [name, address].filter(Boolean).join(' '), lat, lng,
            icon: category, kind: placeCategoryLabel(category), mode: hasPrevious ? mode : 'walking',
            duration: '', fee: '', parking: '', note: value('note') });
    }

    return (
        <form onSubmit={submit}>
            <ModalHead id="edit-heading" title="장소 직접 등록" onClose={onClose} />
            <div className="grid gap-4 p-5 sm:p-6">
                <PlaceRegistrationFields bias={bias} onLocated={() => setError('')} />
                {hasPrevious && <label className="grid gap-1.5 text-sm font-medium">이전 장소에서 오는 이동수단
                    <select name="mode" defaultValue="walking">
                        <option value="walking">도보</option><option value="transit">대중교통</option><option value="driving">자동차</option>
                    </select>
                </label>}
                <label className="grid gap-1.5 text-sm font-medium">방문 메모 <textarea name="note" rows={2} /></label>
                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            </div>
            <ModalFooter>
                <button type="button" className="btn btn-outline" onClick={onClose}>취소</button>
                <button type="submit" className="btn btn-primary">일정에 추가</button>
            </ModalFooter>
        </form>
    );
}

