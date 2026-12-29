import type { ChartNote } from './types';

export type NoteEditorDetails = Omit<ChartNote, 'status' | 'signedAt'>;

export function saveUnsignedNote(details: NoteEditorDetails): ChartNote {
  return { ...details, status: 'unsigned' };
}

export function signNote(draft: ChartNote, signedAt: string): ChartNote {
  return { ...draft, status: 'signed', signedAt };
}

export function templateContent(template: ChartNote['template']): string {
  return template === 'SOAP'
    ? 'S: Subjective\nO: Objective\nA: Assessment\nP: Plan\n'
    : 'Data:\nAssessment:\nPlan:\n';
}
