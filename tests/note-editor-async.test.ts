// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NoteEditor } from '../src/components/NoteEditor';
import type { ChartNote } from '../src/components/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const note: ChartNote = {
  id: 'server-note-1',
  patientId: 'patient-1',
  template: 'SOAP',
  content: 'S: Synthetic note',
  status: 'unsigned',
  author: 'Dr. Jordan Synthetic',
  createdAt: '2026-12-28T12:00:00.000Z',
};

test('waits for the save callback before reporting success', async () => {
  let resolveSave!: (saved: ChartNote) => void;
  const onSaveUnsigned = vi.fn(() => new Promise<ChartNote>((resolve) => {
    resolveSave = resolve;
  }));
  await act(async () => {
    root.render(createElement(NoteEditor, {
      patientId: 'patient-1',
      patientName: 'Avery Example',
      author: 'Dr. Jordan Synthetic',
      onSaveUnsigned,
    }));
  });
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === 'Save unsigned',
  );
  if (!button) throw new Error('Missing save button');

  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(button.disabled).toBe(true);
  expect(container.querySelector('[role="status"]')?.textContent).toBe('Saving unsigned note…');

  await act(async () => {
    resolveSave(note);
    await Promise.resolve();
  });

  expect(button.disabled).toBe(false);
  expect(container.querySelector('[role="status"]')?.textContent).toBe('Saved as unsigned.');
});

test('shows a save error and re-enables the editor action', async () => {
  const onSaveUnsigned = vi.fn().mockRejectedValue(new Error('Synthetic gateway unavailable'));
  await act(async () => {
    root.render(createElement(NoteEditor, {
      patientId: 'patient-1',
      patientName: 'Avery Example',
      author: 'Dr. Jordan Synthetic',
      onSaveUnsigned,
    }));
  });
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === 'Save unsigned',
  );
  if (!button) throw new Error('Missing save button');

  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(container.querySelector('[role="alert"]')?.textContent).toContain('Synthetic gateway unavailable');
  expect(container.textContent).not.toContain('Saved as unsigned.');
  expect(button.disabled).toBe(false);
});

test('marks new editor notes as local drafts', async () => {
  const onSaveUnsigned = vi.fn((draft: ChartNote) => Promise.resolve({ ...draft, id: 'server-note-1' }));
  await act(async () => {
    root.render(createElement(NoteEditor, {
      patientId: 'patient-1',
      patientName: 'Avery Example',
      author: 'Dr. Jordan Synthetic',
      onSaveUnsigned,
    }));
  });
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === 'Save unsigned',
  );
  if (!button) throw new Error('Missing save button');
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });

  expect(onSaveUnsigned.mock.calls[0][0].id).toMatch(/^draft-/);
  expect(onSaveUnsigned.mock.calls[0][0].isLocal).toBe(true);
});

test('prevents content and template edits while a save is pending', async () => {
  let resolveSave!: (saved: ChartNote) => void;
  const onSaveUnsigned = vi.fn(() => new Promise<ChartNote>((resolve) => {
    resolveSave = resolve;
  }));
  const onDraftChange = vi.fn();
  await act(async () => {
    root.render(createElement(NoteEditor, {
      patientId: 'patient-1',
      patientName: 'Avery Example',
      author: 'Dr. Jordan Synthetic',
      initialContent: 'S: Original note',
      onSaveUnsigned,
      onDraftChange,
    }));
  });
  const textarea = container.querySelector('textarea');
  const select = container.querySelector('select');
  const saveButton = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === 'Save unsigned',
  );
  if (!textarea || !select || !saveButton) throw new Error('Missing editor controls');

  await act(async () => {
    saveButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  const disabledDuringSave = textarea.disabled && select.disabled;
  const textareaSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  const selectSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  await act(async () => {
    textareaSetter?.call(textarea, 'S: Edited while saving');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    selectSetter?.call(select, 'DAP');
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const editsDuringSave = onDraftChange.mock.calls.length;

  await act(async () => {
    resolveSave({ ...note, content: 'S: Original note' });
    await Promise.resolve();
  });

  expect(disabledDuringSave).toBe(true);
  expect(editsDuringSave).toBe(0);
});

test('prevents content and template edits while a sign is pending', async () => {
  let resolveSign!: (signed: ChartNote) => void;
  const onSign = vi.fn(() => new Promise<ChartNote>((resolve) => {
    resolveSign = resolve;
  }));
  const onDraftChange = vi.fn();
  await act(async () => {
    root.render(createElement(NoteEditor, {
      patientId: 'patient-1',
      patientName: 'Avery Example',
      author: 'Dr. Jordan Synthetic',
      initialContent: 'S: Original note',
      onSign,
      onDraftChange,
    }));
  });
  const textarea = container.querySelector('textarea');
  const select = container.querySelector('select');
  const signButton = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === 'Sign note',
  );
  if (!textarea || !select || !signButton) throw new Error('Missing editor controls');

  await act(async () => {
    signButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  const disabledDuringSign = textarea.disabled && select.disabled;
  const textareaSetter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  const selectSetter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  await act(async () => {
    textareaSetter?.call(textarea, 'S: Edited while signing');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    selectSetter?.call(select, 'DAP');
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const editsDuringSign = onDraftChange.mock.calls.length;

  await act(async () => {
    resolveSign({ ...note, content: 'S: Original note', status: 'signed' });
    await Promise.resolve();
  });

  expect(disabledDuringSign).toBe(true);
  expect(editsDuringSign).toBe(0);
});