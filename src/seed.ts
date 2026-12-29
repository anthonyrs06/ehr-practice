import type { FhirResource, MedplumClient } from './medplum';

const patientNumbers = ['01', '02', '03', '04', '05'];
const practitionerNumbers = ['01', '02', '03'];
const identifierSystem = 'https://example.org/fhir/synthetic/seed';

function logicalId(typeNumber: number, index: number): string {
  return `${String(typeNumber).padStart(8, '0')}-0000-4000-8000-${String(index + 1).padStart(12, '0')}`;
}

function syntheticIdentifier(kind: string, suffix: string): { system: string; value: string } {
  return { system: identifierSystem, value: `SYNTH-${kind}-${suffix}` };
}

const patientIds = patientNumbers.map((_, index) => logicalId(0, index));
const practitionerIds = practitionerNumbers.map((_, index) => logicalId(1, index));

/** Build deterministic, clearly synthetic FHIR resources for the local chart. */
export function buildSyntheticResources(now: Date): FhirResource[] {
  const patients: FhirResource[] = patientNumbers.map((suffix, index) => ({
    resourceType: 'Patient',
    id: patientIds[index],
    active: true,
    identifier: [syntheticIdentifier('PATIENT', suffix)],
    name: [{ use: 'official', family: 'Synthetic', given: ['Patient', suffix] }],
  }));
  const practitioners: FhirResource[] = practitionerNumbers.map((suffix, index) => ({
    resourceType: 'Practitioner',
    id: practitionerIds[index],
    active: true,
    identifier: [syntheticIdentifier('PRACTITIONER', suffix)],
    name: [{ use: 'official', family: 'Synthetic', given: ['Practitioner', suffix] }],
  }));
  const appointments: FhirResource[] = Array.from({ length: 14 }, (_, index) => {
    const suffix = String(index + 1).padStart(2, '0');
    const start = new Date(now);
    start.setUTCHours(9, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7) + index);
    const end = new Date(start);
    end.setUTCHours(end.getUTCHours() + 1);
    return {
      resourceType: 'Appointment',
      id: logicalId(2, index),
      identifier: [syntheticIdentifier('APPOINTMENT', suffix)],
      status: 'booked',
      start: start.toISOString(),
      end: end.toISOString(),
      minutesDuration: 60,
      participant: [
        { actor: { reference: `Patient/${patientIds[index % patientIds.length]}` }, status: 'accepted' },
        { actor: { reference: `Practitioner/${practitionerIds[index % practitionerIds.length]}` }, status: 'accepted' },
      ],
    };
  });
  const conditions: FhirResource[] = patientNumbers.map((suffix, index) => ({
    resourceType: 'Condition',
    id: logicalId(3, index),
    identifier: [syntheticIdentifier('CONDITION', suffix)],
    clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
    verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: 'confirmed' }] },
    code: {
      coding: [{ system: 'https://example.org/fhir/synthetic/code', code: `SYNTH-CONDITION-${suffix}` }],
      text: `Synthetic behavioral health condition ${suffix}`,
    },
    subject: { reference: `Patient/${patientIds[index]}` },
    onsetDateTime: now.toISOString(),
  }));
  const medicationRequests: FhirResource[] = patientNumbers.map((suffix, index) => ({
    resourceType: 'MedicationRequest',
    id: logicalId(4, index),
    identifier: [syntheticIdentifier('MEDICATION-REQUEST', suffix)],
    status: 'active',
    intent: 'order',
    medicationCodeableConcept: {
      coding: [{ system: 'https://example.org/fhir/synthetic/medication', code: `SYNTH-MEDICATION-${suffix}` }],
      text: `Synthetic medication ${suffix}`,
    },
    subject: { reference: `Patient/${patientIds[index]}` },
    authoredOn: now.toISOString(),
    requester: { reference: `Practitioner/${practitionerIds[index % practitionerIds.length]}` },
  }));
  const notes: FhirResource[] = patientNumbers.map((suffix, index) => {
    const noteText = [
      'Synthetic behavioral health SOAP note',
      `Patient: synthetic-patient-${suffix}`,
      'S: Synthetic intake narrative.',
      'O: Synthetic observation; no real patient data.',
      'A: Synthetic assessment for local chart testing.',
      'P: Synthetic follow-up plan.',
    ].join('\n');
    return {
      resourceType: 'DocumentReference',
      id: logicalId(5, index),
      identifier: [syntheticIdentifier('NOTE', suffix)],
      status: 'current',
      type: { text: 'Synthetic behavioral health SOAP note' },
      subject: { reference: `Patient/${patientIds[index]}` },
      date: now.toISOString(),
      author: [{ reference: `Practitioner/${practitionerIds[index % practitionerIds.length]}` }],
      description: `Synthetic note for patient ${suffix}`,
      content: [{
        attachment: {
          contentType: 'text/plain',
          title: 'Synthetic SOAP note',
          data: Buffer.from(noteText, 'utf8').toString('base64'),
        },
      }],
    };
  });
  return [...patients, ...practitioners, ...appointments, ...conditions, ...medicationRequests, ...notes];
}

function seedQuery(resource: FhirResource): string {
  const identifier = resource.identifier?.find((entry) => entry.system === identifierSystem && entry.value?.startsWith('SYNTH-'));
  if (!identifier?.system || !identifier.value) {
    throw new Error(`Missing synthetic identifier for ${resource.resourceType}`);
  }
  return new URLSearchParams({ identifier: `${identifier.system}|${identifier.value}` }).toString();
}

function remapReferences(value: unknown, references: Map<string, string>): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => remapReferences(item, references));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => {
      if (key === 'reference' && typeof child === 'string') {
        return [key, references.get(child) ?? child];
      }
      return [key, remapReferences(child, references)];
    }));
  }
  return value;
}

/** Write the synthetic chart without deleting or replacing any other resources. */
export async function seedSyntheticData(client: MedplumClient, now = new Date()): Promise<FhirResource[]> {
  const logicalResources = buildSyntheticResources(now);
  const actualReferences = new Map<string, string>();
  const written: FhirResource[] = [];
  for (const logical of logicalResources) {
    if (!logical.id) {
      throw new Error(`Missing logical id for ${logical.resourceType}`);
    }
    const payload = remapReferences(logical, actualReferences) as FhirResource;
    delete payload.id;
    const saved = await client.upsert(payload, seedQuery(logical));
    if (!saved.id) {
      throw new Error(`Medplum did not return an id for ${logical.resourceType}`);
    }
    actualReferences.set(`${logical.resourceType}/${logical.id}`, `${logical.resourceType}/${saved.id}`);
    written.push(saved);
  }
  return written;
}
