import { useEffect, useId, useState, type FormEvent } from 'react';
import {
    changeTripCollaboratorRole, checkTripInvitee, inviteTripCollaborator, listTripCollaborators, removeTripEditor,
    type CollaboratorRole, type TripCollaborator,
} from '../lib/cloudTrips';
import { errorMessage } from '../lib/errors';
import { useConfirm } from '../hooks/useConfirm';
import { useRunner } from '../hooks/useRunner';
import { LoadingSkeleton } from './LoadingSkeleton';
import { Modal, ModalHead } from './Modal';

const roleLabels = { viewer: '보기만', editor: '편집 가능' };

export function TripCollaboratorsDialog({ id, onClose }: { id: string; onClose: () => void }) {
    const emailId = useId();
    const [email, setEmail] = useState('');
    const [verified, setVerified] = useState('');
    const [role, setRole] = useState<CollaboratorRole>('viewer');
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

    function submit(event: FormEvent) {
        event.preventDefault();
        const address = email.trim();
        if (!address || pending) return;
        if (verified !== address) {
            void run('check', async () => {
                const result = await checkTripInvitee(id, address);
                if (result !== 'available') {
                    setNotice(result === 'existing' ? '이미 추가된 회원입니다. 아래 목록에서 권한을 변경할 수 있습니다.'
                        : '추가할 수 있는 회원을 찾지 못했습니다. 상대방의 가입 이메일과 인증 상태를 확인해 주세요.');
                    return;
                }
                setVerified(address);
                setNotice('추가할 수 있는 회원입니다. 공유 권한을 선택해 주세요.');
            });
            return;
        }
        void run('invite', async () => {
            await inviteTripCollaborator(id, address, role);
            setEmail('');
            setVerified('');
            setRole('viewer');
            setNotice('공유했습니다. 상대방의 나의 여행 목록에 바로 표시됩니다.');
            setMembers(await listTripCollaborators(id));
            setLoadError('');
        });
    }

    const updateRole = (member: TripCollaborator, next: CollaboratorRole) => run(member.user_id, async () => {
        await changeTripCollaboratorRole(id, member.user_id, next);
        setMembers(rows => rows?.map(row => row.user_id === member.user_id ? { ...row, role: next } : row));
        setNotice('공유 권한을 변경했습니다.');
    });

    const remove = (member: TripCollaborator) => run(member.user_id, async () => {
        if (!await confirm({ title: '이 회원의 공유 권한을 해제할까요?', message: member.email, confirmLabel: '공유 해제', danger: true })) return;
        await removeTripEditor(id, member.user_id);
        setMembers(rows => rows?.filter(row => row.user_id !== member.user_id));
        setNotice('공유를 해제했습니다.');
    });

    return <Modal open onClose={onClose} labelledBy="trip-collaborators-heading">
        <ModalHead id="trip-collaborators-heading" title="여행 공유" onClose={onClose} />
        <div className="grid gap-4 px-5 py-4">
            <p className="text-sm text-muted">이메일 인증을 마친 회원에게 여행을 공유할 수 있습니다. 공유하면 상대방의 여행 목록에 표시되며 메일은 발송되지 않습니다.</p>
            <form className="grid gap-2" onSubmit={submit}>
                <label htmlFor={emailId} className="text-sm font-medium">회원 이메일</label>
                <div className="flex items-center gap-2">
                    <input id={emailId} type="email" className="h-11 min-w-0 flex-1" autoComplete="email" required maxLength={320}
                        disabled={!!pending} value={email} onChange={event => { setEmail(event.target.value); setVerified(''); setNotice(''); }} />
                    {!verified && <button type="submit" className="btn btn-outline h-11 shrink-0 px-3" disabled={!!pending || !email.trim()}>회원 확인</button>}
                </div>
                {verified && <div className="flex flex-wrap items-end gap-2">
                    <PermissionSelect label="공유 권한" value={role} disabled={!!pending} onChange={setRole} />
                    <button type="submit" className="btn btn-primary min-h-10" disabled={!!pending}>공동 작업자 추가</button>
                </div>}
            </form>
            {notice && <p role="status" className="text-sm">{notice}</p>}
            <div className="border-t border-line pt-3">
                <h3 className="m-0 text-sm font-semibold">공동 작업자</h3>
                <p className="mt-1 text-xs text-muted">여행 삭제와 공유 관리 권한은 여행 소유자에게 있습니다.</p>
            </div>
            {loadError ? <p role="alert" className="text-sm text-danger">{loadError}</p> : !members ? <LoadingSkeleton label="공동 작업자 불러오는 중" /> :
                members.length === 0 ? <p className="text-sm text-muted">공유한 회원이 없습니다.</p> :
                    <ul className="grid list-none gap-2 p-0">{members.map(member => <li key={member.user_id} className="flex flex-wrap items-end justify-between gap-2 rounded-lg border border-line p-2">
                        <span className="min-w-0 flex-1 self-center wrap-anywhere text-sm">{member.email}</span>
                        <PermissionSelect label={member.email + ' 권한'} value={member.role} disabled={!!pending}
                            onChange={next => { if (next !== member.role) void updateRole(member, next); }} />
                        <button type="button" className="btn btn-outline min-h-10 shrink-0" disabled={!!pending} onClick={() => void remove(member)}>공유 해제</button>
                    </li>)}</ul>}
        </div>
    </Modal>;
}

function PermissionSelect({ label, value, disabled, onChange }: {
    label: string; value: CollaboratorRole; disabled: boolean; onChange: (role: CollaboratorRole) => void;
}) {
    return <select aria-label={label} value={value} disabled={disabled} className="place-field min-h-10 w-auto text-sm"
        onChange={event => onChange(event.target.value === 'editor' ? 'editor' : 'viewer')}>
        <option value="viewer">{roleLabels.viewer}</option>
        <option value="editor">{roleLabels.editor}</option>
    </select>;
}
