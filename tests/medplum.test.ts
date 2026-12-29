import { afterEach, expect, test, vi } from 'vitest';
import { MedplumClient } from '../src/medplum';

afterEach(() => vi.unstubAllEnvs());

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/fhir+json' },
  });
}

test('client credentials come from the environment and authorize FHIR requests', async () => {
  vi.stubEnv('MEDPLUM_CLIENT_ID', 'synthetic-client');
  vi.stubEnv('MEDPLUM_CLIENT_SECRET', 'synthetic-secret');
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(jsonResponse({ access_token: 'test-access-token', token_type: 'Bearer', expires_in: 3600 }))
    .mockResolvedValueOnce(jsonResponse({ resourceType: 'Patient', id: 'patient-1' }));
  const client = new MedplumClient({
    baseUrl: 'http://medplum.test',
    fetch: fetchMock as typeof fetch,
  });

  await expect(client.get('Patient', 'patient-1')).resolves.toMatchObject({ id: 'patient-1' });

  expect(fetchMock).toHaveBeenCalledTimes(2);
  const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
  expect(tokenUrl).toBe('http://medplum.test/oauth2/token');
  expect(tokenInit?.method).toBe('POST');
  expect(tokenInit?.body).toContain('grant_type=client_credentials');
  expect(tokenInit?.body).toContain('client_id=synthetic-client');
  expect(tokenInit?.body).toContain('client_secret=synthetic-secret');
  const [fhirUrl, fhirInit] = fetchMock.mock.calls[1];
  expect(fhirUrl).toBe('http://medplum.test/fhir/R4/Patient/patient-1');
  expect(fhirInit?.headers).toBeInstanceOf(Headers);
  expect((fhirInit?.headers as Headers).get('authorization')).toBe('Bearer test-access-token');
  vi.unstubAllEnvs();
});

test('conditional upsert uses an identifier query without a client-assigned id', async () => {
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(jsonResponse({ access_token: 'test-access-token', expires_in: 3600 }))
    .mockResolvedValueOnce(jsonResponse({ resourceType: 'Patient', id: 'server-assigned-id' }));
  const client = new MedplumClient({
    baseUrl: 'http://medplum.test/',
    clientId: 'synthetic-client',
    clientSecret: 'synthetic-secret',
    fetch: fetchMock as typeof fetch,
  });
  const patient = { resourceType: 'Patient', active: true, identifier: [{ value: 'SYNTH-PATIENT-02' }] };

  await client.upsert(patient, 'identifier=SYNTH-PATIENT-02');

  const [url, init] = fetchMock.mock.calls[1];
  expect(url).toBe('http://medplum.test/fhir/R4/Patient?identifier=SYNTH-PATIENT-02');
  expect(init?.method).toBe('PUT');
  expect(init?.headers).toBeInstanceOf(Headers);
  expect((init?.headers as Headers).get('content-type')).toBe('application/fhir+json');
  expect(JSON.parse(String(init?.body))).toEqual(patient);
});

test('search builds a FHIR query and returns the bundle', async () => {
  const bundle = { resourceType: 'Bundle', type: 'searchset', total: 1, entry: [{ resource: { resourceType: 'Patient', id: 'patient-1' } }] };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(jsonResponse({ access_token: 'test-access-token', expires_in: 3600 }))
    .mockResolvedValueOnce(jsonResponse(bundle));
  const client = new MedplumClient({
    baseUrl: 'http://medplum.test',
    clientId: 'synthetic-client',
    clientSecret: 'synthetic-secret',
    fetch: fetchMock as typeof fetch,
  });

  await expect(client.search('Patient', { identifier: 'SYNTH-01', _count: '5' })).resolves.toEqual(bundle);

  expect(fetchMock.mock.calls[1][0]).toBe('http://medplum.test/fhir/R4/Patient?identifier=SYNTH-01&_count=5');
});

test('create posts a new resource to the FHIR collection endpoint', async () => {
  const patient = { resourceType: 'Patient', active: true };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(jsonResponse({ access_token: 'test-access-token', expires_in: 3600 }))
    .mockResolvedValueOnce(jsonResponse({ ...patient, id: 'patient-1' }, 201));
  const client = new MedplumClient({
    baseUrl: 'http://medplum.test',
    clientId: 'synthetic-client',
    clientSecret: 'synthetic-secret',
    fetch: fetchMock as typeof fetch,
  });

  await expect(client.create(patient)).resolves.toMatchObject({ id: 'patient-1' });

  const [url, init] = fetchMock.mock.calls[1];
  expect(url).toBe('http://medplum.test/fhir/R4/Patient');
  expect(init?.method).toBe('POST');
  expect(JSON.parse(String(init?.body))).toEqual(patient);
});
