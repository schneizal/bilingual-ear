import type { LabSettings } from './psychophysics';

export interface CoachSettingDiff {
  key: string;
  label: string;
  fromValue: string;
  toValue: string;
}

export type CoachProposalStatus = 'pending' | 'applied' | 'dismissed';

export interface CoachSettingsProposal {
  id: string;
  title: string;
  reason: string;
  settingsPatch: Partial<LabSettings>;
  diffs: CoachSettingDiff[];
  status: CoachProposalStatus;
  /** Snapshot of the previous values of patched keys to support 1-tap Undo after Apply */
  previousValues?: Partial<LabSettings>;
}

export interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAtIso: string;
  model?: string;
  proposal?: CoachSettingsProposal | null;
}
