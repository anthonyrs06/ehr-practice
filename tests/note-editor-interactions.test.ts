// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { App } from '../src/App';
import { NoteEditor } from '../src/components/NoteEditor';
import type { ChartApi, PatientChartData, WorkspaceData } from '../src/fhir/types';
import {
  syntheticAppointments,
  syntheticClinicians,
  syntheticMedications,
  syntheticNotes,
  syntheticPatients,
  syntheticProblems,
} from '../src/data/synthetic';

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

function mockChartApi(): ChartApi {
  const workspace: WorkspaceData = {
    patients: syntheticPatients,
    problems: syntheticProblems,
    medications: syntheticMedications,
    notes: syntheticNotes,
    appointments: syntheticAppointments,
    clinicians: syntheticClinicians,
  };
  return {
    loadWorkspace: async () => workspace,
    loadPatientChart: async (patientId): Promise<PatientChartData> => ({
      patient: syntheticPatients.find((patient) => patient.id === patientId)!,
      problems: syntheticProblems.filter((problem) => problem.patientId === patientId),
      medications: syntheticMedications.filter((medication) => medication.patientId === patientId),
      notes: syntheticNotes.filter((note) => note.patientId === patientId),
      appointments: syntheticAppointments.filter((appointment) => appointment.patientId === patientId),
    }),
    saveNote: async (note) => ({ ...note, id: `server-${note.id}` }),
    signNote: async (note) => ({ ...note, id: `server-${note.id}` }),
  };
}

async function renderApp() {
  await act(async () => {
    root.render(createElement(App, { api: mockChartApi() }));
    await Promise.resolve();
  });
}

async function renderNoteEditor(initialContent: string) {
  await act(async () =>
    root.render(
      createElement(NoteEditor, {
        patientId: 'patient-avery-example',
        patientName: 'Avery Example',
        author: 'Dr. Jordan Synthetic',
        initialContent,
      }),
    ),
  );
}

async function selectTemplate(template: 'SOAP' | 'DAP') {
  const select = container.querySelector('select');
  if (!select) throw new Error('Missing template select');
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  await act(async () => {
    setter?.call(select, template);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function noteContent() {
  const textarea = container.querySelector('textarea');
  if (!textarea) throw new Error('Missing note content textarea');
  return textarea.value;
}

function statusMessage() {
  return container.querySelector('[role="status"]')?.textContent;
}

async function clickButton(label: string) {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === label,
  );
  if (!button) throw new Error(`Missing button: ${label}`);
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

async function clickPatient(name: string) {
  const button = Array.from(container.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.includes(name),
  );
  if (!button) throw new Error(`Missing patient button: ${name}`);
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

async function typeNoteContent(content: string) {
  const textarea = container.querySelector('textarea');
  if (!textarea) throw new Error('Missing note content textarea');
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    'value',
  )?.set;
  await act(async () => {
    setter?.call(textarea, content);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function matchingTimelineEntries(content: string) {
  const timeline = container.querySelector('section[aria-labelledby="notes-heading"]');
  return Array.from(timeline?.querySelectorAll('article') ?? []).filter((entry) =>
    entry.textContent?.includes(content),
  );
}

test('save unsigned after signing preserves the signed chart entry', async () => {
  const content = 'Sign then save unsigned regression';
  await renderApp();
  await typeNoteContent(content);
  await clickButton('Sign note');

  expect(matchingTimelineEntries(content)[0]?.textContent).toContain('Signed');

  await clickButton('Save unsigned');

  expect(
    matchingTimelineEntries(content).some((entry) => entry.textContent?.includes('Signed')),
  ).toBe(true);
});

test('template switching preserves initial and typed content', async () => {
  const initialContent = 'Initial SOAP content must survive';
  const typedContent = 'Typed DAP content must survive';
  await renderNoteEditor(initialContent);

  await selectTemplate('DAP');
  expect(noteContent()).toBe(initialContent);

  await typeNoteContent(typedContent);
  await selectTemplate('SOAP');
  expect(noteContent()).toBe(typedContent);
});

test.each([
  { button: 'Save unsigned', successMessage: 'Saved as unsigned.' },
  { button: 'Sign note', successMessage: 'Signed by Dr. Jordan Synthetic.' },
])('does not show $successMessage when its callback is missing', async ({ button }) => {
  await renderNoteEditor('Draft without callbacks');
  await clickButton(button);

  expect(statusMessage()).toBe('Unsaved draft.');
});

test('patient switching restores each unsaved draft without mixing patients', async () => {
  const averyDraft = 'Avery private unsaved draft';
  const blakeDraft = 'Blake private unsaved draft';
  await renderApp();
  await typeNoteContent(averyDraft);

  await clickPatient('Blake Sample');
  expect(noteContent()).not.toBe(averyDraft);
  await typeNoteContent(blakeDraft);

  await clickPatient('Avery Example');
  expect(noteContent()).toBe(averyDraft);

  await clickPatient('Blake Sample');
  expect(noteContent()).toBe(blakeDraft);
});
