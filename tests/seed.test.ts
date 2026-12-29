import { expect, test, vi } from 'vitest';
import { MedplumClient, type FhirResource } from '../src/medplum';
import { buildSyntheticResources, seedSyntheticData } from '../src/seed';

const now = new Date('2026-01-07T12:00:00.000Z');

function collectReferences(value: unknown, references: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectReferences(item, references);
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, child] of Object.entries(value)) {
      if (key === 'reference' && typeof child === 'string') references.push(child);
      else collectReferences(child, references);
    }
  }
  return references;
}

test('synthetic seed contains exactly five patients and three practitioners', () => {
  const resources = buildSyntheticResources(now);
  const patients = resources.filter((resource) => resource.resourceType === 'Patient');
  const practitioners = resources.filter((resource) => resource.resourceType === 'Practitioner');

  expect(patients).toHaveLength(5);
  expect(practitioners).toHaveLength(3);
  expect(patients.every((patient) => JSON.stringify(patient.identifier).includes('SYNTH-PATIENT-'))).toBe(true);
  expect(practitioners.every((practitioner) => JSON.stringify(practitioner.identifier).includes('SYNTH-PRACTITIONER-'))).toBe(true);
});

test('resources have stable synthetic identifiers and UUID logical ids', () => {
  const resources = buildSyntheticResources(now);
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  expect(resources.every((resource) => typeof resource.id === 'string' && uuid.test(resource.id))).toBe(true);
  expect(resources.every((resource) => JSON.stringify(resource.identifier).includes('SYNTH-'))).toBe(true);
  expect(new Set(resources.map((resource) => JSON.stringify(resource.identifier))).size).toBe(resources.length);
});

test('appointments cover fourteen consecutive days', () => {
  const resources = buildSyntheticResources(now);
  const appointments = resources.filter((resource) => resource.resourceType === 'Appointment');
  const starts = appointments.map((appointment) => String(appointment.start));

  expect(appointments).toHaveLength(14);
  expect(new Set(starts).size).toBe(14);
  const times = starts.map((start) => new Date(start).getTime());
  expect(Math.max(...times) - Math.min(...times)).toBe(13 * 24 * 60 * 60 * 1000);
  expect(appointments.every((appointment) => appointment.minutesDuration === 60 && appointment.minuteDuration === undefined)).toBe(true);
});

test('each synthetic patient has a linked condition, medication request, and note', () => {
  const resources = buildSyntheticResources(now);
  const patients = resources.filter((resource) => resource.resourceType === 'Patient');

  for (const patient of patients) {
    const reference = `Patient/${patient.id}`;
    expect(resources).toContainEqual(expect.objectContaining({ resourceType: 'Condition', subject: { reference } }));
    expect(resources).toContainEqual(expect.objectContaining({ resourceType: 'MedicationRequest', subject: { reference } }));
    expect(resources).toContainEqual(expect.objectContaining({ resourceType: 'DocumentReference', subject: { reference } }));
  }
  expect(resources.filter((resource) => resource.resourceType === 'Condition')).toHaveLength(5);
  expect(resources.filter((resource) => resource.resourceType === 'MedicationRequest')).toHaveLength(5);
  expect(resources.filter((resource) => resource.resourceType === 'DocumentReference')).toHaveLength(5);
});

test('seed reruns reconcile by identifier and remap references to server ids', async () => {
  const stored = new Map<string, FhirResource>();
  let nextId = 0;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/oauth2/token')) {
      return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: 3600 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    const url = new URL(String(input));
    const resourceType = url.pathname.split('/').filter(Boolean).pop() ?? '';
    const identifier = url.searchParams.get('identifier');
    if (!identifier) throw new Error('Expected an identifier-based upsert');
    const body = JSON.parse(String(init?.body)) as FhirResource;
    expect(body.id).toBeUndefined();
    const key = `${resourceType}:${identifier}`;
    const id = stored.get(key)?.id ?? `server-${++nextId}`;
    const saved = { ...body, id };
    stored.set(key, saved);
    return new Response(JSON.stringify(saved), {
      status: 200,
      headers: { 'content-type': 'application/fhir+json' },
    });
  });
  const client = new MedplumClient({
    baseUrl: 'http://medplum.test',
    clientId: 'synthetic-client',
    clientSecret: 'synthetic-secret',
    fetch: fetchMock as typeof fetch,
  });
  const resources = buildSyntheticResources(now);

  const first = await seedSyntheticData(client, now);
  const second = await seedSyntheticData(client, now);

  expect(stored.size).toBe(resources.length);
  expect(first).toHaveLength(resources.length);
  expect(second).toEqual(first);
  const writes = fetchMock.mock.calls.filter(([input]) => String(input).includes('/fhir/R4/'));
  expect(writes).toHaveLength(resources.length * 2);
  expect(writes.every(([input, init]) => init?.method === 'PUT' && new URL(String(input)).searchParams.has('identifier'))).toBe(true);
  const actualReferences = new Set([...stored.values()].map((resource) => `${resource.resourceType}/${resource.id}`));
  for (const resource of stored.values()) {
    for (const reference of collectReferences(resource)) {
      expect(actualReferences).toContain(reference);
    }
  }
});

test('conditional upserts isolate the exact synthetic identifier from collisions and multiple matches', async () => {
  const identifierSystem = 'https://example.org/fhir/synthetic/seed';
  const nonSeedPatients: FhirResource[] = [
    {
      resourceType: 'Patient',
      id: 'non-seed-1',
      identifier: [{ system: 'https://example.org/fhir/other', value: 'SYNTH-PATIENT-01' }],
    },
    {
      resourceType: 'Patient',
      id: 'non-seed-2',
      identifier: [{ system: 'https://example.org/fhir/another', value: 'SYNTH-PATIENT-01' }],
    },
  ];
  const stored = [...nonSeedPatients];
  let nextId = 0;
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/oauth2/token')) {
      return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: 3600 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    const url = new URL(String(input));
    const resourceType = url.pathname.split('/').filter(Boolean).pop() ?? '';
    const identifier = url.searchParams.get('identifier');
    if (!identifier) throw new Error('Expected an identifier-based upsert');
    const body = JSON.parse(String(init?.body)) as FhirResource;
    const separator = identifier.indexOf('|');
    const matches = stored.filter((resource) => resource.resourceType === resourceType
      && resource.identifier?.some((entry) => separator === -1
        ? entry.value === identifier
        : entry.system === identifier.slice(0, separator) && entry.value === identifier.slice(separator + 1)));
    if (matches.length > 1) {
      return new Response(JSON.stringify({ resourceType: 'OperationOutcome' }), {
        status: 409,
        headers: { 'content-type': 'application/fhir+json' },
      });
    }
    const existing = matches[0];
    const saved = { ...body, id: existing?.id ?? `server-${++nextId}` };
    if (existing) stored.splice(stored.indexOf(existing), 1, saved);
    else stored.push(saved);
    return new Response(JSON.stringify(saved), {
      status: 200,
      headers: { 'content-type': 'application/fhir+json' },
    });
  });
  const client = new MedplumClient({
    baseUrl: 'http://medplum.test',
    clientId: 'synthetic-client',
    clientSecret: 'synthetic-secret',
    fetch: fetchMock as typeof fetch,
  });
  const resources = buildSyntheticResources(now);

  const first = await seedSyntheticData(client, now);
  const second = await seedSyntheticData(client, now);

  expect(second).toEqual(first);
  expect(stored.filter((resource) => resource.id?.startsWith('non-seed-'))).toEqual(nonSeedPatients);
  expect(stored.filter((resource) => resource.identifier?.some((entry) => entry.system === identifierSystem
    && entry.value === 'SYNTH-PATIENT-01'))).toHaveLength(1);
  const patientWrite = fetchMock.mock.calls.find(([input]) => new URL(String(input)).pathname.endsWith('/Patient'));
  if (!patientWrite) throw new Error('Expected a Patient upsert');
  const patientRequest = String(patientWrite[0]);
  expect(patientRequest).toContain(`?identifier=${encodeURIComponent(`${identifierSystem}|SYNTH-PATIENT-01`)}`);
  expect(patientRequest).not.toContain('|');
  expect(new URL(patientRequest).searchParams.get('identifier')).toBe(`${identifierSystem}|SYNTH-PATIENT-01`);
  expect(first).toHaveLength(resources.length);
});
