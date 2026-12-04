import { useEffect, useState, type FormEvent } from 'react';
import { inviteTripEditor, listTripCollaborators, removeTripEditor, type TripCollaborator } from '../lib/cloudTrips';
import { errorMessage } from '../lib/errors';
import { useConfirm } from '../hooks/useConfirm';
import { useRunner } from '../hooks/useRunner';
import { LoadingSkeleton } from './LoadingSkeleton';
import { Modal, ModalHead } from './Modal';

export function TripCollaboratorsDialog({ id, onClose }: { id: string; onClose: () => void }) {
    const [email, setEmail] = useState('');
    const [members, setMembers] = useState<TripCollaborator[]>();
    const [loadError, setLoadError] = useState('');
    const [notice, setNotice] = useState('');
    const { pending, run } = useRunner();
    const confirm = useConfirm();

    useEffect(() => {
        let active = true;
        void listTripCollaborators(id).then(rows => { if (active) setMembers(rows); },
            error => { if (active) setLoadError(errorMessage(error)); });
        return () => { active = false; };
    }, [id]);

    const invite = (event: FormEvent) => {
        event.preventDefault();
        const address = email.trim();
        if (!address) return;
        void run('invite', async () => {
            await inviteTripEditor(id, address);
            setEmail('');
            setNotice('초대했습니다. 이 회원의 여행 목록에 표시됩니다.');
            setMembers(await listTripCollaborators(id));
            setLoadError('');
        });
    };

    const remove = (member: TripCollaborator) => run(member.user_id, async () => {
        if (!await confirm({ title: '공동 편집 권한을 해제할까요?', message: member.email, confirmLabel: '공유 해제', danger: true })) return;
        await removeTripEditor(id, member.user_id);
        setMembers(rows => rows?.filter(row => row.user_id !== member.user_id));
        setNotice('공유를 해제했습니다.');
    });

    return <Modal open onClose={onClose} labelledBy="trip-collaborators-heading">
        <ModalHead id="trip-collaborators-heading" title="여행 공유" onClose={onClose} />
        <div className="grid gap-4 px-5 py-4">
            <p className="text-sm text-muted">가입 후 이메일 인증을 마친 회원을 초대하면 이 여행을 함께 보고 편집할 수 있습니다.</p>
            <form className="flex flex-wrap items-end gap-2" onSubmit={invite}>
                <label className="field min-w-40 flex-1">회원 이메일
                    <input type="email" autoComplete="email" required maxLength={320} value={email} onChange={event => setEmail(event.target.value)} />
                </label>
                <button type="submit" className="btn btn-primary" disabled={!!pending}>초대</button>
            </form>
            {notice && <p role="status" className="text-sm">{notice}</p>}
            <h3 className="m-0 text-sm font-semibold">공동 편집자</h3>
            {loadError ? <p role="alert" className="text-sm text-danger">{loadError}</p> : !members ? <LoadingSkeleton label="공동 편집자 불러오는 중" /> :
                members.length === 0 ? <p className="text-sm text-muted">초대한 회원이 없습니다.</p> :
                    <ul className="grid list-none gap-2 p-0">{members.map(member => <li key={member.user_id} className="flex items-center justify-between gap-2 rounded-lg border border-line p-2">
                        <span className="min-w-0 wrap-anywhere text-sm">{member.email}</span>
                        <button type="button" className="btn btn-outline shrink-0" disabled={!!pending} onClick={() => void remove(member)}>공유 해제</button>
                    </li>)}</ul>}
        </div>
    </Modal>;
}
