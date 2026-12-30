import { expect, test } from 'vitest';
import { sanitizeClaim } from '../src/agents/claimScrubber';

const syntheticClaim = {
  claimId: 'claim-synthetic-1',
  patientId: 'patient-synthetic-1',
  encounterId: 'encounter-synthetic-1',
  providerId: 'provider-synthetic-1',
  serviceDate: '2026-12-28',
  diagnosisCode: 'F41.1',
  procedureCode: '90837',
  units: 1,
  chargeAmount: 150,
  notes: 'Synthetic follow-up',
};

test('sanitizeClaim removes accidental identifier fields without mutating the claim', () => {
  const input = {
    ...syntheticClaim,
    patientName: 'Avery Example',
    ssn: '000-00-0000',
    dateOfBirth: '1986-04-12',
    email: 'avery@example.test',
    phone: '555-010-1001',
    address: '100 Synthetic Way',
    details: { mrn: 'MRN-123', note: 'Synthetic local detail' },
  };

  const result = sanitizeClaim(input);

  expect(result).toEqual({
    ...syntheticClaim,
    details: { note: 'Synthetic local detail' },
  });
  expect(input.patientName).toBe('Avery Example');
  expect(input.details.mrn).toBe('MRN-123');
});
