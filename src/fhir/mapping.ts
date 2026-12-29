import type { Patient } from '../components/types';
import type { FhirResource } from './types';

export const NOTE_SIGNED_AT_URL = 'https://example.org/fhir/synthetic/note-signed-at';
export const NOTE_TEMPLATE_URL = 'https://example.org/fhir/synthetic/note-template';

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function codeableText(value: unknown): string | undefined {
  const code = asRecord(value);
  const directText = asString(code.text);
  if (directText) return directText;
  const coding = asArray(code.coding)[0];
  return asString(asRecord(coding).text)
    ?? asString(asRecord(coding).display)
    ?? asString(asRecord(coding).code);
}

function patientPronouns(resource: FhirResource): string {
  const extension = asArray(resource.extension).find((candidate) => {
    const url = asString(asRecord(candidate).url);
    return url?.includes('patient-pronouns') ?? false;
  });
  const value = asRecord(extension);
  return asString(value.valueString)
    ?? codeableText(value.valueCodeableConcept)
    ?? '';
}

function formatAddress(value: unknown): string {
  const address = asRecord(value);
  const locality = [asString(address.state), asString(address.postalCode)]
    .filter((part): part is string => Boolean(part))
    .join(' ');
  return [
    ...asArray(address.line).map(asString).filter((part): part is string => Boolean(part)),
    asString(address.city),
    locality,
    asString(address.country),
  ].filter((part): part is string => Boolean(part)).join(', ');
}

function referenceId(value: unknown): string {
  const reference = asString(asRecord(value).reference) ?? '';
  return reference.split('/').filter(Boolean).pop() ?? '';
}

function codingCode(value: unknown): string | undefined {
  const coding = asArray(asRecord(value).coding)[0];
  return asString(asRecord(coding).code);
}

function extensionValue(resource: FhirResource, url: string): string | undefined {
  const extension = asArray(resource.extension).find(
    (candidate) => asString(asRecord(candidate).url) === url,
  );
  const value = asRecord(extension);
  return asString(value.valueDateTime) ?? asString(value.valueString);
}

function decodeBase64(value: string): string {
  const binary = globalThis.atob(value);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function noteContent(resource: FhirResource): string {
  const content = asRecord(asArray(resource.content)[0]);
  const attachment = asRecord(content.attachment);
  const data = asString(attachment.data);
  return data ? decodeBase64(data) : asString(attachment.text) ?? '';
}

/** Map the synthetic FHIR Patient representation used by the chart. */
export function mapPatient(resource: FhirResource): Patient {
  const name = asRecord(asArray(resource.name)[0]);
  const given = asArray(name.given).map(asString).filter((part): part is string => Boolean(part));
  const fullName = [ ...given, asString(name.family) ]
    .filter((part): part is string => Boolean(part))
    .join(' ') || asString(name.text) || '';
  const telecom = asArray(resource.telecom);
  const phone = telecom.find((entry) => asRecord(entry).system === 'phone');
  const email = telecom.find((entry) => asRecord(entry).system === 'email');
  const gender = asString(resource.gender);

  return {
    id: resource.id ?? '',
    name: fullName,
    dateOfBirth: asString(resource.birthDate) ?? '',
    sex: gender === 'female' ? 'Female' : gender === 'male' ? 'Male' : gender === 'other' ? 'Nonbinary' : gender ?? '',
    pronouns: patientPronouns(resource),
    phone: asString(asRecord(phone).value) ?? '',
    email: asString(asRecord(email).value) ?? '',
    address: formatAddress(asArray(resource.address)[0]),
  };
}

/** Map a synthetic Practitioner to the schedule's clinician display type. */
export function mapPractitioner(
  resource: FhirResource,
): import('../components/types').Clinician {
  const name = asRecord(asArray(resource.name)[0]);
  const fullName = [
    ...asArray(name.given).map(asString).filter((part): part is string => Boolean(part)),
    asString(name.family),
  ].filter((part): part is string => Boolean(part)).join(' ') || asString(name.text) || '';
  const qualification = asRecord(asArray(resource.qualification)[0]);

  return {
    id: resource.id ?? '',
    name: fullName,
    role: codeableText(qualification.code) ?? asString(resource.role) ?? '',
  };
}

/** Map a FHIR Condition to the problem list in the chart. */
export function mapCondition(resource: FhirResource): import('../components/types').Problem {
  const status = codingCode(resource.clinicalStatus);
  return {
    id: resource.id ?? '',
    patientId: referenceId(resource.subject),
    description: codeableText(resource.code) ?? '',
    status: status === 'resolved' || status === 'inactive' ? 'resolved' : 'active',
    ...(asString(resource.onsetDateTime) || asString(resource.onsetDate)
      ? { onsetDate: asString(resource.onsetDateTime) ?? asString(resource.onsetDate) }
      : {}),
  };
}

/** Map a FHIR MedicationRequest to the medication list in the chart. */
export function mapMedicationRequest(
  resource: FhirResource,
): import('../components/types').Medication {
  const dosage = asRecord(asArray(resource.dosageInstruction)[0]);
  const doseRate = asRecord(asArray(dosage.doseAndRate)[0]);
  const quantity = asRecord(doseRate.doseQuantity);
  const doseValue = quantity.value;
  const dose = [
    typeof doseValue === 'number' ? String(doseValue) : undefined,
    asString(quantity.unit),
  ].filter((part): part is string => Boolean(part)).join(' ');
  const medication = resource.medicationCodeableConcept ?? resource.medicationReference;

  return {
    id: resource.id ?? '',
    patientId: referenceId(resource.subject),
    name: codeableText(medication) ?? asString(asRecord(medication).display) ?? '',
    dose: dose || asString(dosage.text) || '',
    frequency: codeableText(asRecord(dosage.timing).code) || asString(dosage.text) || '',
    status: resource.status === 'active' ? 'active' : 'discontinued',
  };
}

/** Map a FHIR DocumentReference to a note in the chart timeline. */
export function mapDocumentReference(
  resource: FhirResource,
): import('../components/types').ChartNote {
  const signedAt = extensionValue(resource, NOTE_SIGNED_AT_URL)
    ?? (resource.docStatus === 'final' ? asString(resource.date) : undefined);
  const template = extensionValue(resource, NOTE_TEMPLATE_URL)
    ?? codeableText(resource.type)
    ?? '';
  const encounter = asRecord(resource.context);
  const author = asRecord(asArray(resource.author)[0]);
  const meta = asRecord(resource.meta);

  return {
    id: resource.id ?? '',
    patientId: referenceId(resource.subject),
    ...(referenceId(asArray(encounter.encounter)[0])
      ? { encounterId: referenceId(asArray(encounter.encounter)[0]) }
      : {}),
    template: template.toUpperCase().includes('DAP') ? 'DAP' : 'SOAP',
    content: noteContent(resource),
    status: resource.docStatus === 'final' || signedAt ? 'signed' : 'unsigned',
    author: asString(author.display) ?? asString(author.reference) ?? '',
    createdAt: asString(resource.date) ?? asString(meta.lastUpdated) ?? '',
    ...(signedAt ? { signedAt } : {}),
  };
}

/** Map a FHIR Appointment to the two-week schedule. */
export function mapAppointment(
  resource: FhirResource,
): import('../components/types').Appointment {
  const participants = asArray(resource.participant);
  const patient = participants.find((participant) =>
    asString(asRecord(asRecord(participant).actor).reference)?.includes('Patient/'),
  );
  const practitioner = participants.find((participant) =>
    asString(asRecord(asRecord(participant).actor).reference)?.includes('Practitioner/'),
  );
  const reason = asArray(resource.reasonCode)[0] ?? resource.serviceType ?? resource.appointmentType;
  const reasonText = codeableText(reason)?.toLowerCase() ?? '';
  const start = asString(resource.start) ?? '';
  const end = asString(resource.end);
  const calculatedDuration = end && start
    ? Math.max(0, Math.round((Date.parse(end) - Date.parse(start)) / 60000))
    : 0;
  const duration = typeof resource.minutesDuration === 'number'
    ? resource.minutesDuration
    : calculatedDuration;

  return {
    id: resource.id ?? '',
    patientId: referenceId(asRecord(patient).actor),
    clinicianId: referenceId(asRecord(practitioner).actor),
    start,
    durationMinutes: duration,
    kind: reasonText.includes('intake') ? 'Intake' : reasonText.includes('check') ? 'Check-in' : 'Follow-up',
  };
}
