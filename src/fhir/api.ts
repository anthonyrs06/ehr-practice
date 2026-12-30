import {
  mapAppointment,
  mapCondition,
  mapDocumentReference,
  mapMedicationRequest,
  mapPatient,
  mapPractitioner,
  NOTE_SIGNED_AT_URL,
  NOTE_TEMPLATE_URL,
} from './mapping';
import type { FhirBundle, FhirResource, PatientChartData, WorkspaceData } from './types';
import type { ChartNote, Patient } from '../components/types';

function encodeBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return globalThis.btoa(binary);
}

function isValidResourceId(id: string): boolean {
  return /^[A-Za-z0-9.-]{1,64}$/.test(id);
}

function resourceIdFromLocation(location: string): string | undefined {
  const path = location.split(/[?#]/, 1)[0];
  const match = path.match(/(?:^|\/)DocumentReference\/([A-Za-z0-9.-]{1,64})(?:\/_history\/[^/]+)?\/?$/);
  if (match) return match[1];
  return /^[A-Za-z0-9.-]{1,64}$/.test(path) ? path : undefined;
}

function resolveNextLink(next: string, current: string): string {
  const currentIsAbsolute = /^https?:\/\//.test(current);
  const base = currentIsAbsolute
    ? current
    : `https://fhir.local${current.startsWith('/') ? current : `/${current}`}`;
  const resolved = new URL(next, base);
  return !currentIsAbsolute && resolved.origin === 'https://fhir.local'
    ? `${resolved.pathname}${resolved.search}`
    : resolved.toString();
}

function noteResource(note: ChartNote, forceSigned = false): FhirResource {
  const signed = forceSigned || note.status === 'signed';
  const id = note.id && !note.isLocal && isValidResourceId(note.id) ? note.id : undefined;
  return {
    resourceType: 'DocumentReference',
    ...(id ? { id } : {}),
    status: 'current',
    docStatus: signed ? 'final' : 'preliminary',
    type: { text: `${note.template} note` },
    subject: { reference: `Patient/${note.patientId}` },
    ...(note.encounterId
      ? { context: { encounter: [{ reference: `Encounter/${note.encounterId}` }] } }
      : {}),
    date: note.createdAt,
    author: [{ display: note.author }],
    content: [{
      attachment: { contentType: 'text/plain', data: encodeBase64(note.content) },
    }],
    extension: [
      { url: NOTE_TEMPLATE_URL, valueString: note.template },
      ...(note.signedAt ? [{ url: NOTE_SIGNED_AT_URL, valueDateTime: note.signedAt }] : []),
    ],
  };
}

/** A small browser-safe FHIR R4 client for the chart UI. */
export class FhirChartApi {
  private readonly fetchImpl: typeof fetch;

  constructor(fetchImpl: typeof fetch = globalThis.fetch) {
    this.fetchImpl = fetchImpl;
  }

  async searchPatients(): Promise<Patient[]> {
    const resources = await this.search('Patient');
    return resources.map(mapPatient);
  }

  async loadWorkspace(): Promise<WorkspaceData> {
    const [patients, appointments, practitioners] = await Promise.all([
      this.search('Patient'),
      this.search('Appointment'),
      this.search('Practitioner'),
    ]);
    return {
      patients: patients.map(mapPatient),
      // Clinical resources are loaded by loadPatientChart with a patient filter.
      // Workspace-wide clinical searches can be rejected by FHIR servers.
      problems: [],
      medications: [],
      notes: [],
      appointments: appointments.map(mapAppointment),
      clinicians: practitioners.map(mapPractitioner),
    };
  }

  async loadPatientChart(patientId: string): Promise<PatientChartData> {
    const [patient, conditions, medications, notes, appointments] = await Promise.all([
      this.request<FhirResource>(`/fhir/R4/Patient/${encodeURIComponent(patientId)}`),
      this.search('Condition', { patient: patientId }),
      this.search('MedicationRequest', { patient: patientId }),
      this.search('DocumentReference', { patient: patientId }),
      this.search('Appointment', { patient: patientId }),
    ]);
    return {
      patient: mapPatient(patient),
      problems: conditions.map(mapCondition),
      medications: medications.map(mapMedicationRequest),
      notes: notes.map(mapDocumentReference),
      appointments: appointments.map(mapAppointment),
    };
  }

  async saveNote(note: ChartNote): Promise<ChartNote> {
    return this.writeNote(note);
  }

  async signNote(note: ChartNote): Promise<ChartNote> {
    const signedNote = note.status === 'signed' && note.signedAt
      ? note
      : { ...note, status: 'signed' as const, signedAt: note.signedAt ?? new Date().toISOString() };
    return this.writeNote(signedNote, true);
  }

  private async writeNote(note: ChartNote, forceSigned = false): Promise<ChartNote> {
    const resource = noteResource(note, forceSigned);
    const id = resource.id;
    const { response, body } = await this.requestResource(
      id
        ? `/fhir/R4/DocumentReference/${encodeURIComponent(id)}`
        : '/fhir/R4/DocumentReference',
      {
        method: id ? 'PUT' : 'POST',
        headers: { 'content-type': 'application/fhir+json' },
        body: JSON.stringify(resource),
      },
    );
    const saved: Partial<FhirResource> = body && typeof body === 'object' && !Array.isArray(body)
      ? body as FhirResource
      : {};
    const location = response.headers.get('Location');
    const savedId = typeof saved.id === 'string' && saved.id
      ? saved.id
      : location ? resourceIdFromLocation(location) : id;
    if (!savedId) {
      throw new Error('FHIR create did not return a resource id or Location header');
    }
    return mapDocumentReference({
      ...resource,
      ...saved,
      id: savedId,
    });
  }

  private async search(resourceType: string, params: Record<string, string> = {}): Promise<FhirResource[]> {
    const query = new URLSearchParams(params).toString();
    let path: string | undefined = `/fhir/R4/${encodeURIComponent(resourceType)}${query ? `?${query}` : ''}`;
    const visited = new Set<string>();
    const resources: FhirResource[] = [];

    while (path) {
      if (visited.has(path)) {
        throw new Error(`FHIR ${resourceType} pagination loop detected`);
      }
      visited.add(path);
      const bundle: FhirBundle = await this.request<FhirBundle>(path);
      if (bundle.resourceType !== 'Bundle') {
        throw new Error(`FHIR ${resourceType} search did not return a Bundle`);
      }
      resources.push(...(bundle.entry ?? []).flatMap((entry) => entry.resource ? [entry.resource] : []));
      const next: string | undefined = bundle.link?.find((link) => link.relation === 'next')?.url;
      path = next ? resolveNextLink(next, path) : undefined;
    }
    return resources;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const { body } = await this.requestResource(path, init);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new Error('FHIR response did not contain a resource');
    }
    return body as T;
  }

  private async requestResource(
    path: string,
    init: RequestInit = {},
  ): Promise<{ response: Response; body?: unknown }> {
    if (!this.fetchImpl) {
      throw new Error('Fetch is unavailable; the local FHIR gateway cannot be reached');
    }
    const response = await this.fetchImpl.call(globalThis, path, {
      method: 'GET',
      ...init,
      headers: { accept: 'application/fhir+json', ...init.headers },
    });
    if (!response.ok) {
      throw new Error(`FHIR request failed with status ${response.status}`);
    }
    const text = await response.text();
    if (!text.trim()) return { response };
    try {
      return { response, body: JSON.parse(text) as unknown };
    } catch {
      throw new Error('FHIR response was not valid JSON');
    }
  }
}
