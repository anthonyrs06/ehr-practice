import type { Appointment, Clinician, Patient } from '../components/types';

export const syntheticPatients: Patient[] = [
  {
    id: 'patient-avery-example',
    name: 'Avery Example',
    dateOfBirth: '1986-04-12',
    sex: 'Female',
    pronouns: 'she/her',
    phone: '(555) 010-1001',
    email: 'avery.example@example.test',
    address: '100 Synthetic Way, Exampletown, ST 10001',
  },
  {
    id: 'patient-blake-sample',
    name: 'Blake Sample',
    dateOfBirth: '1992-08-23',
    sex: 'Male',
    pronouns: 'he/him',
    phone: '(555) 010-1002',
    email: 'blake.sample@example.test',
    address: '101 Synthetic Way, Exampletown, ST 10001',
  },
  {
    id: 'patient-casey-demo',
    name: 'Casey Demo',
    dateOfBirth: '1978-11-05',
    sex: 'Nonbinary',
    pronouns: 'they/them',
    phone: '(555) 010-1003',
    email: 'casey.demo@example.test',
    address: '102 Synthetic Way, Exampletown, ST 10001',
  },
  {
    id: 'patient-devon-test',
    name: 'Devon Test',
    dateOfBirth: '2001-02-17',
    sex: 'Female',
    pronouns: 'she/her',
    phone: '(555) 010-1004',
    email: 'devon.test@example.test',
    address: '103 Synthetic Way, Exampletown, ST 10001',
  },
  {
    id: 'patient-emery-fixture',
    name: 'Emery Fixture',
    dateOfBirth: '1965-06-30',
    sex: 'Male',
    pronouns: 'he/him',
    phone: '(555) 010-1005',
    email: 'emery.fixture@example.test',
    address: '104 Synthetic Way, Exampletown, ST 10001',
  },
];

export const syntheticProblems: import('../components/types').Problem[] = [
  {
    id: 'problem-anxiety',
    patientId: 'patient-avery-example',
    description: 'Generalized anxiety disorder',
    status: 'active',
    onsetDate: '2026-09-14',
  },
  {
    id: 'problem-sleep',
    patientId: 'patient-avery-example',
    description: 'Insomnia',
    status: 'active',
    onsetDate: '2026-10-02',
  },
  {
    id: 'problem-other-patient',
    patientId: 'patient-blake-sample',
    description: 'Other patient problem',
    status: 'active',
  },
];

export const syntheticMedications: import('../components/types').Medication[] = [
  {
    id: 'medication-sertraline',
    patientId: 'patient-avery-example',
    name: 'Sertraline',
    dose: '50 mg',
    frequency: 'Once daily',
    status: 'active',
  },
  {
    id: 'medication-melatonin',
    patientId: 'patient-avery-example',
    name: 'Melatonin',
    dose: '3 mg',
    frequency: 'At bedtime as needed',
    status: 'active',
  },
  {
    id: 'medication-other-patient',
    patientId: 'patient-blake-sample',
    name: 'Other patient medication',
    dose: '10 mg',
    frequency: 'Once daily',
    status: 'active',
  },
];

export const syntheticNotes: import('../components/types').ChartNote[] = [
  {
    id: 'note-initial-assessment',
    patientId: 'patient-avery-example',
    encounterId: 'encounter-initial',
    template: 'SOAP',
    content: 'Initial assessment\nPatient reports anxiety and disrupted sleep.',
    status: 'signed',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-11-02T15:00:00.000Z',
    signedAt: '2026-11-02T15:20:00.000Z',
  },
  {
    id: 'note-follow-up',
    patientId: 'patient-avery-example',
    encounterId: 'encounter-follow-up',
    template: 'DAP',
    content: 'Follow-up\nPatient reports improved sleep.',
    status: 'signed',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-14T16:00:00.000Z',
    signedAt: '2026-12-14T16:10:00.000Z',
  },
  {
    id: 'note-unsigned-draft',
    patientId: 'patient-avery-example',
    encounterId: 'encounter-unsigned',
    template: 'SOAP',
    content: 'Unsigned follow-up draft',
    status: 'unsigned',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-21T16:00:00.000Z',
  },
  {
    id: 'note-other-patient',
    patientId: 'patient-blake-sample',
    template: 'SOAP',
    content: 'Other patient note',
    status: 'signed',
    author: 'Dr. Jordan Synthetic',
    createdAt: '2026-12-20T16:00:00.000Z',
    signedAt: '2026-12-20T16:05:00.000Z',
  },
];

export const syntheticClinicians: Clinician[] = [
  {
    id: 'clinician-jordan',
    name: 'Dr. Jordan Synthetic',
    role: 'Psychiatrist',
  },
  {
    id: 'clinician-morgan',
    name: 'Dr. Morgan Sample',
    role: 'Therapist',
  },
  {
    id: 'clinician-riley',
    name: 'Dr. Riley Demo',
    role: 'Clinical social worker',
  },
];

export const syntheticScheduleStart = '2026-12-28';

export const syntheticAppointments: Appointment[] = [
  {
    id: 'appointment-001',
    patientId: 'patient-avery-example',
    clinicianId: 'clinician-jordan',
    start: '2026-12-28T09:00:00.000Z',
    durationMinutes: 50,
    kind: 'Follow-up',
  },
  {
    id: 'appointment-002',
    patientId: 'patient-blake-sample',
    clinicianId: 'clinician-morgan',
    start: '2026-12-29T10:00:00.000Z',
    durationMinutes: 60,
    kind: 'Intake',
  },
  {
    id: 'appointment-003',
    patientId: 'patient-casey-demo',
    clinicianId: 'clinician-jordan',
    start: '2026-12-31T14:00:00.000Z',
    durationMinutes: 30,
    kind: 'Check-in',
  },
  {
    id: 'appointment-004',
    patientId: 'patient-devon-test',
    clinicianId: 'clinician-riley',
    start: '2027-01-02T09:30:00.000Z',
    durationMinutes: 45,
    kind: 'Follow-up',
  },
  {
    id: 'appointment-005',
    patientId: 'patient-emery-fixture',
    clinicianId: 'clinician-morgan',
    start: '2027-01-05T11:00:00.000Z',
    durationMinutes: 50,
    kind: 'Follow-up',
  },
  {
    id: 'appointment-006',
    patientId: 'patient-avery-example',
    clinicianId: 'clinician-jordan',
    start: '2027-01-07T13:00:00.000Z',
    durationMinutes: 30,
    kind: 'Check-in',
  },
  {
    id: 'appointment-007',
    patientId: 'patient-blake-sample',
    clinicianId: 'clinician-riley',
    start: '2027-01-10T09:00:00.000Z',
    durationMinutes: 60,
    kind: 'Intake',
  },
];
