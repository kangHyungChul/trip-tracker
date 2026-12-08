export const memberRoleLabels = { member: '회원', admin: '관리자', super_admin: '슈퍼관리자' } as const;
export type MemberRole = keyof typeof memberRoleLabels;
export type AssignableMemberRole = Exclude<MemberRole, 'super_admin'>;

export function isAdminRole(role: unknown): role is 'admin' | 'super_admin' {
    return role === 'admin' || role === 'super_admin';
}
