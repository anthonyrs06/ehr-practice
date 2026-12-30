import type { SignedEncounter } from '../billing/types';

export const syntheticEncounter: SignedEncounter = {
  id: 'encounter-synthetic-001',
  patientId: 'patient-avery-example',
  patientName: 'Avery Example',
  clinicianId: 'clinician-jordan',
  clinicianName: 'Dr. Jordan Synthetic',
  noteId: 'note-initial-assessment',
  status: 'signed',
  start: '2026-12-28T15:00:00.000Z',
  end: '2026-12-28T15:50:00.000Z',
  signedAt: '2026-12-28T15:20:00.000Z',
  diagnoses: [
    {
      system: 'ICD-10-CM',
      code: 'F41.1',
      display: 'Generalized anxiety disorder',
    },
    {
      system: 'ICD-10-CM',
      code: 'G47.00',
      display: 'Insomnia, unspecified',
    },
  ],
  procedures: [
    {
      system: 'CPT',
      code: '90834',
      display: 'Psychotherapy, 45 minutes',
    },
  ],
};
