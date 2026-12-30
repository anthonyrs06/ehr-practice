import { expect, test } from 'vitest';
import { createClaimDraft } from '../src/billing/draftClaims';
import { syntheticEncounter } from '../src/data/billingSynthetic';

test('maps a signed synthetic encounter to a draft claim', () => {
  const claim = createClaimDraft(syntheticEncounter);

  expect(claim).toEqual({
    id: 'claim-draft-encounter-synthetic-001',
    status: 'draft',
    encounterId: 'encounter-synthetic-001',
    patientId: 'patient-avery-example',
    clinicianId: 'clinician-jordan',
    createdAt: '2026-12-28T15:20:00.000Z',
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
    lines: [
      {
        sequence: 1,
        procedure: {
          system: 'CPT',
          code: '90834',
          display: 'Psychotherapy, 45 minutes',
        },
        diagnosisSequence: [1, 2],
        units: 1,
      },
    ],
  });
});
