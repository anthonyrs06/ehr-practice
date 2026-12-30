import { expect, test } from 'vitest';
import {
  mapAppointment,
  mapCondition,
  mapDocumentReference,
  mapMedicationRequest,
  mapPatient,
  mapPractitioner,
} from '../src/fhir/mapping';

test('maps a synthetic FHIR Patient to the chart demographics', () => {
  const patient = mapPatient({
    resourceType: 'Patient',
    id: 'synthetic-patient-1',
    name: [{ use: 'official', given: ['Avery'], family: 'Example' }],
    birthDate: '1986-04-12',
    gender: 'female',
    telecom: [
      { system: 'phone', value: '(555) 010-1001' },
      { system: 'email', value: 'avery.example@example.test' },
    ],
    address: [{
      line: ['100 Synthetic Way'],
      city: 'Exampletown',
      state: 'ST',
      postalCode: '10001',
    }],
    extension: [{
      url: 'http://hl7.org/fhir/StructureDefinition/patient-pronouns',
      valueString: 'she/her',
    }],
  });

  expect(patient).toEqual({
    id: 'synthetic-patient-1',
    name: 'Avery Example',
    dateOfBirth: '1986-04-12',
    sex: 'Female',
    pronouns: 'she/her',
    phone: '(555) 010-1001',
    email: 'avery.example@example.test',
    address: '100 Synthetic Way, Exampletown, ST 10001',
  });
});

test('maps a synthetic FHIR Condition to a chart problem', () => {
  expect(mapCondition({
    resourceType: 'Condition',
    id: 'synthetic-condition-1',
    subject: { reference: 'Patient/synthetic-patient-1' },
    code: { text: 'Synthetic anxiety' },
    clinicalStatus: { coding: [{ code: 'active' }] },
    onsetDateTime: '2026-09-14T00:00:00.000Z',
  })).toEqual({
    id: 'synthetic-condition-1',
    patientId: 'synthetic-patient-1',
    description: 'Synthetic anxiety',
    status: 'active',
    onsetDate: '2026-09-14T00:00:00.000Z',
  });
});

test('maps a synthetic FHIR MedicationRequest to a chart medication', () => {
  expect(mapMedicationRequest({
    resourceType: 'MedicationRequest',
    id: 'synthetic-medication-1',
    subject: { reference: 'Patient/synthetic-patient-1' },
    medicationCodeableConcept: { text: 'Synthetic sertraline' },
    status: 'active',
    dosageInstruction: [{
      text: '50 mg once daily',
      timing: { code: { text: 'Once daily' } },
      doseAndRate: [{ doseQuantity: { value: 50, unit: 'mg' } }],
    }],
  })).toEqual({
    id: 'synthetic-medication-1',
    patientId: 'synthetic-patient-1',
    name: 'Synthetic sertraline',
    dose: '50 mg',
    frequency: 'Once daily',
    status: 'active',
  });
});

test('decodes a synthetic DocumentReference and maps its signature metadata', () => {
  expect(mapDocumentReference({
    resourceType: 'DocumentReference',
    id: 'synthetic-note-1',
    subject: { reference: 'Patient/synthetic-patient-1' },
    context: { encounter: [{ reference: 'Encounter/synthetic-encounter-1' }] },
    type: { text: 'SOAP note' },
    status: 'current',
    docStatus: 'final',
    date: '2026-12-28T12:00:00.000Z',
    author: [{ display: 'Dr. Jordan Synthetic' }],
    content: [{
      attachment: {
        contentType: 'text/plain',
        data: Buffer.from('S: Synthetic note', 'utf8').toString('base64'),
      },
    }],
    extension: [{
      url: 'https://example.org/fhir/synthetic/note-signed-at',
      valueDateTime: '2026-12-28T12:05:00.000Z',
    }],
  })).toEqual({
    id: 'synthetic-note-1',
    patientId: 'synthetic-patient-1',
    encounterId: 'synthetic-encounter-1',
    template: 'SOAP',
    content: 'S: Synthetic note',
    status: 'signed',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-28T12:00:00.000Z',
    signedAt: '2026-12-28T12:05:00.000Z',
  });
});

test('maps a synthetic FHIR Appointment to the schedule', () => {
  expect(mapAppointment({
    resourceType: 'Appointment',
    id: 'synthetic-appointment-1',
    status: 'booked',
    start: '2026-12-28T09:00:00.000Z',
    end: '2026-12-28T09:50:00.000Z',
    minutesDuration: 50,
    reasonCode: [{ text: 'Follow-up' }],
    participant: [
      { actor: { reference: 'Patient/synthetic-patient-1' } },
      { actor: { reference: 'Practitioner/synthetic-practitioner-1' } },
    ],
  })).toEqual({
    id: 'synthetic-appointment-1',
    patientId: 'synthetic-patient-1',
    clinicianId: 'synthetic-practitioner-1',
    start: '2026-12-28T09:00:00.000Z',
    durationMinutes: 50,
    kind: 'Follow-up',
  });
});

test('maps a synthetic FHIR Practitioner for schedule display', () => {
  expect(mapPractitioner({
    resourceType: 'Practitioner',
    id: 'synthetic-practitioner-1',
    name: [{ given: ['Jordan'], family: 'Synthetic' }],
    qualification: [{ code: { text: 'Psychiatrist' } }],
  })).toEqual({
    id: 'synthetic-practitioner-1',
    name: 'Jordan Synthetic',
    role: 'Psychiatrist',
  });
});