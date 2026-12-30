import { expect, test, vi } from 'vitest';
import { FhirChartApi } from '../src/fhir/api';
import type { ChartNote } from '../src/components/types';

function jsonResponse(value: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/fhir+json', ...headers },
  });
}

test('searches Patients through the relative FHIR R4 endpoint', async () => {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse({
    resourceType: 'Bundle',
    type: 'searchset',
    entry: [{
      resource: {
        resourceType: 'Patient',
        id: 'synthetic-patient-1',
        name: [{ given: ['Avery'], family: 'Example' }],
      },
    }],
  }));
  const api = new FhirChartApi(fetchMock as typeof fetch);

  await expect(api.searchPatients()).resolves.toEqual([
    expect.objectContaining({ id: 'synthetic-patient-1', name: 'Avery Example' }),
  ]);
  expect(fetchMock).toHaveBeenCalledWith(
    '/fhir/R4/Patient',
    expect.objectContaining({ method: 'GET' }),
  );
});

test('loads the selected patient chart with patient-scoped FHIR searches', async () => {
  const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/fhir/R4/Patient/synthetic-patient-1') {
      return Promise.resolve(jsonResponse({
        resourceType: 'Patient', id: 'synthetic-patient-1', name: [{ family: 'Example', given: ['Avery'] }],
      }));
    }
    if (url.startsWith('/fhir/R4/Condition?')) {
      return Promise.resolve(jsonResponse({ resourceType: 'Bundle', entry: [{ resource: {
        resourceType: 'Condition', id: 'condition-1', subject: { reference: 'Patient/synthetic-patient-1' },
        code: { text: 'Synthetic condition' }, clinicalStatus: { coding: [{ code: 'active' }] },
      } }] }));
    }
    if (url.startsWith('/fhir/R4/MedicationRequest?')) {
      return Promise.resolve(jsonResponse({ resourceType: 'Bundle', entry: [] }));
    }
    if (url.startsWith('/fhir/R4/DocumentReference?')) {
      return Promise.resolve(jsonResponse({ resourceType: 'Bundle', entry: [] }));
    }
    if (url.startsWith('/fhir/R4/Appointment?')) {
      return Promise.resolve(jsonResponse({ resourceType: 'Bundle', entry: [] }));
    }
    return Promise.reject(new Error(`Unexpected URL: ${url}`));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  const chart = await api.loadPatientChart('synthetic-patient-1');

  expect(chart.patient.name).toBe('Avery Example');
  expect(chart.problems).toEqual([
    expect.objectContaining({ id: 'condition-1', patientId: 'synthetic-patient-1' }),
  ]);
  expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual(expect.arrayContaining([
    '/fhir/R4/Condition?patient=synthetic-patient-1',
    '/fhir/R4/MedicationRequest?patient=synthetic-patient-1',
    '/fhir/R4/DocumentReference?patient=synthetic-patient-1',
    '/fhir/R4/Appointment?patient=synthetic-patient-1',
  ]));
});

test('loads only workspace-level FHIR collections and leaves clinical data to patient charts', async () => {
  const resources: Record<string, Record<string, unknown>> = {
    Patient: { resourceType: 'Patient', id: 'patient-1', name: [{ family: 'Example', given: ['Avery'] }] },
    Appointment: { resourceType: 'Appointment', id: 'appointment-1', start: '2026-12-28T09:00:00.000Z', participant: [{ actor: { reference: 'Patient/patient-1' } }, { actor: { reference: 'Practitioner/practitioner-1' } }] },
    Practitioner: { resourceType: 'Practitioner', id: 'practitioner-1', name: [{ family: 'Synthetic', given: ['Jordan'] }] },
  };
  const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const resourceType = String(input).split('/').pop()?.split('?')[0] ?? '';
    const resource = resources[resourceType];
    if (!resource) return Promise.reject(new Error(`Unexpected URL: ${String(input)}`));
    return Promise.resolve(jsonResponse({ resourceType: 'Bundle', entry: [{ resource }] }));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  const workspace = await api.loadWorkspace();

  expect(workspace.patients).toHaveLength(1);
  expect(workspace.problems).toEqual([]);
  expect(workspace.medications).toEqual([]);
  expect(workspace.notes).toEqual([]);
  expect(workspace.appointments).toHaveLength(1);
  expect(workspace.clinicians).toEqual([expect.objectContaining({ id: 'practitioner-1', name: 'Jordan Synthetic' })]);
  expect(fetchMock.mock.calls.map((call) => String(call[0]))).toEqual(expect.arrayContaining([
    '/fhir/R4/Patient',
    '/fhir/R4/Appointment',
    '/fhir/R4/Practitioner',
  ]));
  expect(fetchMock.mock.calls.map((call) => String(call[0]))).not.toEqual(expect.arrayContaining([
    '/fhir/R4/Condition',
    '/fhir/R4/MedicationRequest',
    '/fhir/R4/DocumentReference',
  ]));
});

test('follows Bundle.link next pages until all resources are loaded', async () => {
  const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('page=2')) {
      return Promise.resolve(jsonResponse({
        resourceType: 'Bundle',
        entry: [{ resource: { resourceType: 'Patient', id: 'patient-2', name: [{ family: 'Second', given: ['Page'] }] } }],
      }));
    }
    return Promise.resolve(jsonResponse({
      resourceType: 'Bundle',
      link: [{ relation: 'next', url: '/fhir/R4/Patient?page=2' }],
      entry: [{ resource: { resourceType: 'Patient', id: 'patient-1', name: [{ family: 'First', given: ['Page'] }] } }],
    }));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  await expect(api.searchPatients()).resolves.toEqual([
    expect.objectContaining({ id: 'patient-1', name: 'Page First' }),
    expect.objectContaining({ id: 'patient-2', name: 'Page Second' }),
  ]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls[1][0]).toBe('/fhir/R4/Patient?page=2');
});

test('does not let a rejected clinical query block workspace loading', async () => {
  const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/fhir/R4/Condition') return Promise.reject(new Error('clinical search rejected'));
    if (url === '/fhir/R4/Patient' || url === '/fhir/R4/Appointment' || url === '/fhir/R4/Practitioner') {
      return Promise.resolve(jsonResponse({ resourceType: 'Bundle', entry: [] }));
    }
    return Promise.reject(new Error(`Unexpected URL: ${url}`));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  await expect(api.loadWorkspace()).resolves.toMatchObject({
    patients: [], problems: [], medications: [], notes: [], appointments: [], clinicians: [],
  });
});

test('creates an unsigned DocumentReference through the FHIR API', async () => {
  const note: ChartNote = {
    id: 'draft-local-note',
    isLocal: true,
    patientId: 'patient-1',
    template: 'SOAP',
    content: 'S: Synthetic note',
    status: 'unsigned',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
  };
  const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
    const resource = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return Promise.resolve(jsonResponse({ ...resource, id: 'server-note-1' }, 201));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  const saved = await api.saveNote(note);

  expect(saved).toEqual(expect.objectContaining({
    id: 'server-note-1',
    patientId: 'patient-1',
    content: 'S: Synthetic note',
    status: 'unsigned',
  }));
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/fhir/R4/DocumentReference');
  expect(init?.method).toBe('POST');
  const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
  expect(body).toMatchObject({
    resourceType: 'DocumentReference',
    docStatus: 'preliminary',
    subject: { reference: 'Patient/patient-1' },
    type: { text: 'SOAP note' },
  });
  expect(body).not.toHaveProperty('id');
});

test('handles a create with a Location-only response and does not create it twice', async () => {
  const note: ChartNote = {
    id: '',
    patientId: 'patient-1',
    template: 'SOAP',
    content: 'S: Synthetic note',
    status: 'unsigned',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
  };
  const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'POST') {
      return Promise.resolve(new Response(null, {
        status: 201,
        headers: { Location: '/fhir/R4/DocumentReference/server-note-1/_history/1' },
      }));
    }
    return Promise.resolve(new Response(null, { status: 200 }));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  const saved = await api.saveNote(note);
  expect(saved.id).toBe('server-note-1');
  expect(saved.content).toBe(note.content);

  await api.saveNote(saved);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
  expect(fetchMock.mock.calls[1][0]).toBe('/fhir/R4/DocumentReference/server-note-1');
  expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT');
});

test('handles empty and minimal POST and PUT responses', async () => {
  const note: ChartNote = {
    id: 'server-note-1',
    patientId: 'patient-1',
    template: 'SOAP',
    content: 'S: Synthetic note',
    status: 'unsigned',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
  };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(jsonResponse({}, 200));
  const api = new FhirChartApi(fetchMock as typeof fetch);

  await expect(api.saveNote(note)).resolves.toMatchObject({ id: 'server-note-1', content: note.content });
  await expect(api.signNote(note)).resolves.toMatchObject({ id: 'server-note-1', status: 'signed' });

  const createFetch = vi.fn().mockResolvedValue(jsonResponse({}, 201, {
    Location: 'DocumentReference/server-note-2',
  }));
  const createApi = new FhirChartApi(createFetch as typeof fetch);
  await expect(createApi.saveNote({ ...note, id: '' })).resolves.toMatchObject({ id: 'server-note-2' });
});

test('signs an existing note with a FHIR update', async () => {
  const note: ChartNote = {
    id: 'server-note-1',
    patientId: 'patient-1',
    template: 'DAP',
    content: 'Data: Synthetic note',
    status: 'signed',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
    signedAt: '2026-12-28T12:05:00.000Z',
  };
  const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
    const resource = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return Promise.resolve(jsonResponse(resource));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  const signed = await api.signNote(note);

  expect(signed.status).toBe('signed');
  expect(signed.signedAt).toBe('2026-12-28T12:05:00.000Z');
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/fhir/R4/DocumentReference/server-note-1');
  expect(init?.method).toBe('PUT');
  expect(JSON.parse(String(init?.body))).toMatchObject({
    id: 'server-note-1',
    docStatus: 'final',
    extension: expect.arrayContaining([
      expect.objectContaining({ valueDateTime: '2026-12-28T12:05:00.000Z' }),
    ]),
  });
});

test('updates a server-assigned id even when it begins with draft-', async () => {
  const note: ChartNote = {
    id: 'draft-server-assigned',
    patientId: 'patient-1',
    template: 'SOAP',
    content: 'S: Synthetic note',
    status: 'unsigned',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
  };
  const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
    const resource = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return Promise.resolve(jsonResponse({ ...resource, id: note.id }));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  await api.saveNote(note);

  expect(fetchMock.mock.calls[0][0]).toBe('/fhir/R4/DocumentReference/draft-server-assigned');
  expect(fetchMock.mock.calls[0][1]?.method).toBe('PUT');
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({
    id: 'draft-server-assigned',
  });
});

test('treats client-only note ids as creates rather than FHIR update paths', async () => {
  const note: ChartNote = {
    id: '_R_0_',
    patientId: 'patient-1',
    template: 'SOAP',
    content: 'S: Synthetic note',
    status: 'unsigned',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
  };
  const fetchMock = vi.fn().mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => {
    const resource = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return Promise.resolve(jsonResponse({ ...resource, id: 'server-note-1' }, 201));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  await api.saveNote(note);

  expect(fetchMock.mock.calls[0][0]).toBe('/fhir/R4/DocumentReference');
  expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
});

test('surfaces non-success FHIR responses', async () => {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: 'offline' }, 503));
  const api = new FhirChartApi(fetchMock as typeof fetch);

  await expect(api.searchPatients()).rejects.toThrow('FHIR request failed with status 503');
});

test('invokes native-style fetch with the global receiver', async () => {
  const fetchMock = vi.fn(function (this: unknown) {
    if (this !== globalThis) throw new Error('Illegal invocation');
    return Promise.resolve(jsonResponse({ resourceType: 'Bundle', entry: [] }));
  });
  const api = new FhirChartApi(fetchMock as typeof fetch);

  await expect(api.searchPatients()).resolves.toEqual([]);
});
