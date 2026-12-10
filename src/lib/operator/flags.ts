import { OperatorFlag } from '@/models/MinutesOperator';

export const featureKeys = [
  'new_workspaces',
  'uploads',
  'ai_drafting',
] as const;
export type FeatureKey = (typeof featureKeys)[number];

export async function featureEnabled(key: FeatureKey) {
  const flag = (await OperatorFlag.findOne({ key })
    .select('enabled -_id')
    .lean()) as { enabled: boolean } | null;
  return flag ? flag.enabled : true;
}

export async function featureList() {
  const stored = (await OperatorFlag.find()
    .select('key enabled reason changedBy changedAt -_id')
    .lean()) as unknown as {
    key: FeatureKey;
    enabled: boolean;
    reason: string;
    changedBy: string;
    changedAt: Date;
  }[];
  return featureKeys.map(
    (key) =>
      stored.find((entry) => entry.key === key) || {
        key,
        enabled: true,
        reason: 'Default',
        changedBy: 'system',
        changedAt: null,
      }
  );
}
