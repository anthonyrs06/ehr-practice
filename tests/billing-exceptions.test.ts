import { expect, test } from 'vitest';
import { createClaimDraft } from '../src/billing/draftClaims';
import { findMissingInformationExceptions } from '../src/billing/exceptions';
import { syntheticEncounter } from '../src/data/billingSynthetic';

test('reports missing diagnosis information', () => {
  const claim = {
    ...createClaimDraft(syntheticEncounter),
    diagnoses: [],
  };

  const exceptions = findMissingInformationExceptions(claim);

  expect(exceptions.map((exception) => exception.code)).toEqual([
    'missing-diagnosis',
  ]);
});

test('reports missing procedure information', () => {
  const claim = {
    ...createClaimDraft(syntheticEncounter),
    lines: [],
  };

  const exceptions = findMissingInformationExceptions(claim);

  expect(exceptions.map((exception) => exception.code)).toEqual([
    'missing-procedure',
  ]);
});

test('reports missing claim identifiers', () => {
  const claim = {
    ...createClaimDraft(syntheticEncounter),
    patientId: '',
    encounterId: '',
    clinicianId: '',
  };

  const exceptions = findMissingInformationExceptions(claim);

  expect(exceptions.map((exception) => exception.code)).toEqual([
    'missing-patient',
    'missing-encounter',
    'missing-clinician',
  ]);
});

test('reports a procedure line without a diagnosis link', () => {
  const claim = createClaimDraft(syntheticEncounter);
  const incomplete = {
    ...claim,
    lines: claim.lines.map((line) => ({ ...line, diagnosisSequence: [] })),
  };

  const exceptions = findMissingInformationExceptions(incomplete);

  expect(exceptions.map((exception) => exception.code)).toEqual([
    'missing-diagnosis-link',
  ]);
});
