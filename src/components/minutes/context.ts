import type { Member, Workspace } from '@/lib/minutes/types';

export interface Identity {
  id: string;
  name: string;
  email: string;
}
/** What every workspace view needs from the app shell. */
export interface ViewContext {
  demo: boolean;
  identity: Identity;
  workspace: Workspace;
  member: Member | undefined;
  /** Everyone in the workspace you may look up by email (the demo keeps the full sample here). */
  allMembers: Member[];
  busy: boolean;
  run: (operation: () => Promise<void>) => Promise<void>;
  notify: (message: string) => void;
  /** Applies a change to the current workspace in local state, after the server (or demo) accepted it. */
  updateWorkspace: (update: (workspace: Workspace) => Workspace) => void;
}
export type Access = 'viewer' | 'editor' | 'admin';
export const accessLabels: Record<Access, string> = {
  viewer: 'Can view',
  editor: 'Can write',
  admin: 'Admin',
};
export const accessHelp: Record<Access, string> = {
  viewer: 'Reads records published to this space',
  editor: 'Writes records here and submits them for review',
  admin: 'Manages people and publishes records here',
};
