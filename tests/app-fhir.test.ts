// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from '../src/App';
import type { ChartApi, PatientChartData, WorkspaceData } from '../src/fhir/types';
import type { ChartNote, Patient } from '../src/components/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const patient: Patient = {
  id: 'synthetic-patient-1',
  name: 'Avery Example',
  dateOfBirth: '1986-04-12',
  sex: 'Female',
  pronouns: 'she/her',
  phone: '(555) 010-1001',
  email: 'avery.example@example.test',
  address: '100 Synthetic Way, Exampletown, ST 10001',
};

const workspace: WorkspaceData = {
  patients: [patient],
  problems: [],
  medications: [],
  notes: [],
  appointments: [],
  clinicians: [],
};

const chart: PatientChartData = {
  patient,
  problems: [{
    id: 'synthetic-condition-1',
    patientId: patient.id,
    description: 'Synthetic anxiety',
    status: 'active',
  }],
  medications: [],
  notes: [],
  appointments: [],
};

function mockApi(): ChartApi {
  return {
    loadWorkspace: vi.fn().mockResolvedValue(workspace),
    loadPatientChart: vi.fn().mockResolvedValue(chart),
    saveNote: vi.fn(),
    signNote: vi.fn(),
  };
}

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

async function renderApp(api: ChartApi) {
  await act(async () => {
    root.render(createElement(App, { api }));
    await Promise.resolve();
  });
}

test('loads the workspace and selected chart through the injected FHIR API', async () => {
  const api = mockApi();
  await renderApp(api);

  expect(api.loadWorkspace).toHaveBeenCalledTimes(1);
  expect(api.loadPatientChart).toHaveBeenCalledWith(patient.id);
  expect(container.textContent).toContain('Avery Example');
  expect(container.textContent).toContain('Synthetic anxiety');
  expect(container.textContent).toContain('Notes timeline');
});

test('saves an unsigned note through the API and adds it to the timeline', async () => {
  const api = mockApi();
  const saveNote = vi.fn().mockImplementation(async (note: ChartNote) => ({
    ...note,
    id: 'server-note-1',
  }));
  api.saveNote = saveNote;
  await renderApp(api);

  const textarea = container.querySelector('textarea');
  if (!textarea) throw new Error('Missing note editor');
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  await act(async () => {
    setter?.call(textarea, 'S: Synthetic saved note');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const saveButton = Array.from(container.querySelectorAll('button')).find(
    (button) => button.textContent === 'Save unsigned',
  );
  if (!saveButton) throw new Error('Missing save button');
  await act(async () => {
    saveButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });

  expect(saveNote).toHaveBeenCalledWith(expect.objectContaining({
    patientId: patient.id,
    content: 'S: Synthetic saved note',
    status: 'unsigned',
  }));
  const timeline = container.querySelector('section[aria-labelledby="notes-heading"]');
  expect(timeline?.textContent).toContain('S: Synthetic saved note');
  expect(timeline?.textContent).toContain('Unsigned');
});

test('signs a note through the API and updates the timeline signature', async () => {
  const api = mockApi();
  const signNote = vi.fn().mockImplementation(async (note: ChartNote) => ({
    ...note,
    id: 'server-note-signed',
    status: 'signed' as const,
    signedAt: '2026-12-28T12:05:00.000Z',
  }));
  api.signNote = signNote;
  await renderApp(api);

  const textarea = container.querySelector('textarea');
  if (!textarea) throw new Error('Missing note editor');
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  await act(async () => {
    setter?.call(textarea, 'Data: Synthetic signed note');
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const signButton = Array.from(container.querySelectorAll('button')).find(
    (button) => button.textContent === 'Sign note',
  );
  if (!signButton) throw new Error('Missing sign button');
  await act(async () => {
    signButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });

  expect(signNote).toHaveBeenCalledWith(expect.objectContaining({
    patientId: patient.id,
    content: 'Data: Synthetic signed note',
    status: 'signed',
  }));
  const timeline = container.querySelector('section[aria-labelledby="notes-heading"]');
  expect(timeline?.textContent).toContain('Data: Synthetic signed note');
  expect(timeline?.textContent).toContain('Signed');
});

test('shows a chart loading error and retries through the API', async () => {
  const api = mockApi();
  api.loadPatientChart = vi.fn().mockRejectedValue(new Error('Synthetic gateway offline'));
  await renderApp(api);

  expect(container.querySelector('[role="alert"]')?.textContent).toContain('Synthetic gateway offline');
  const retryButton = Array.from(container.querySelectorAll('button')).find(
    (button) => button.textContent === 'Retry chart',
  );
  if (!retryButton) throw new Error('Missing chart retry button');
  api.loadPatientChart = vi.fn().mockResolvedValue(chart);
  await act(async () => {
    retryButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });

  expect(api.loadPatientChart).toHaveBeenCalledWith(patient.id);
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(container.textContent).toContain('Synthetic anxiety');
});

test('keeps the current chart when the selected patient is clicked again', async () => {
  const api = mockApi();
  await renderApp(api);
  const patientButton = Array.from(container.querySelectorAll('button')).find(
    (button) => button.textContent?.includes('Avery Example'),
  );
  if (!patientButton) throw new Error('Missing patient button');

  await act(async () => {
    patientButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await Promise.resolve();
  });

  expect(api.loadPatientChart).toHaveBeenCalledTimes(1);
  expect(container.textContent).toContain('Synthetic anxiety');
});

test('keeps the current chart when workspace reloads with an unchanged selected patient', async () => {
  let resolveReloadedChart!: (data: PatientChartData) => void;
  const api = mockApi();
  api.loadPatientChart = vi.fn()
    .mockResolvedValueOnce(chart)
    .mockImplementationOnce(() => new Promise<PatientChartData>((resolve) => {
      resolveReloadedChart = resolve;
    }));
  await renderApp(api);
  expect(container.textContent).toContain('Synthetic anxiety');

  const reloadedApi = {
    ...api,
    loadWorkspace: vi.fn().mockResolvedValue(workspace),
  };
  await act(async () => {
    root.render(createElement(App, { api: reloadedApi }));
    await Promise.resolve();
    await Promise.resolve();
  });

  expect(container.textContent).toContain('Synthetic anxiety');

  await act(async () => {
    resolveReloadedChart(chart);
    await Promise.resolve();
  });
});