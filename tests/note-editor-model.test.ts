import { expect, test } from 'vitest';
import {
  saveUnsignedNote,
  signNote,
  templateContent,
} from '../src/components/noteEditorModel';

test('saveUnsignedNote creates an unsigned note without a signature', () => {
  const note = saveUnsignedNote({
    id: 'note-editor-1',
    patientId: 'patient-avery-example',
    encounterId: 'encounter-1',
    template: 'SOAP',
    content: 'S: Synthetic patient report',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
  });

  expect(note).toEqual({
    id: 'note-editor-1',
    patientId: 'patient-avery-example',
    encounterId: 'encounter-1',
    template: 'SOAP',
    content: 'S: Synthetic patient report',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
    status: 'unsigned',
  });
  expect(note.signedAt).toBeUndefined();
});

test('signNote preserves the draft identity and adds a signature timestamp', () => {
  const draft = saveUnsignedNote({
    id: 'note-editor-1',
    patientId: 'patient-avery-example',
    template: 'DAP',
    content: 'Data: Synthetic session summary',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
  });

  const signed = signNote(draft, '2026-12-28T12:05:00.000Z');

  expect(signed).toEqual({
    ...draft,
    status: 'signed',
    signedAt: '2026-12-28T12:05:00.000Z',
  });
  expect(signed.id).toBe(draft.id);
  expect(signed.createdAt).toBe(draft.createdAt);
});

test('templateContent provides SOAP and DAP section prompts', () => {
  expect(templateContent('SOAP')).toBe('S: Subjective\nO: Objective\nA: Assessment\nP: Plan\n');
  expect(templateContent('DAP')).toBe('Data:\nAssessment:\nPlan:\n');
});
