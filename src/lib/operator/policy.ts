export type OperatorRole = 'owner' | 'operations' | 'support' | 'auditor';
export type OperatorAction =
  'view' | 'support' | 'incidents' | 'revoke_session' | 'backup' | 'grant';

const permissions: Record<OperatorRole, OperatorAction[]> = {
  owner: ['view', 'support', 'incidents', 'revoke_session', 'backup', 'grant'],
  operations: ['view', 'support', 'incidents', 'revoke_session', 'backup'],
  support: ['view', 'support'],
  auditor: ['view'],
};

export function canOperate(role: OperatorRole, action: OperatorAction) {
  return permissions[role]?.includes(action) === true;
}

export function operatorText(value: unknown, label: string, max: number) {
  if (typeof value !== 'string') throw new Error(`${label} must be text.`);
  const text = value.trim();
  if (!text || text.length > max)
    throw new Error(`${label} must be 1–${max} characters.`);
  return text;
}

export function validOperatorRole(value: unknown): value is OperatorRole {
  return (
    value === 'owner' ||
    value === 'operations' ||
    value === 'support' ||
    value === 'auditor'
  );
}
