import { expect, test } from 'vitest';
import { validateIntakeConsent } from '../src/components/intakeConsentModel';
import type { IntakeConsentDetails } from '../src/components/intakeConsentModel';

const validDetails: IntakeConsentDetails = {
  patientId: 'patient-avery-example',
  patientName: 'Avery Example',
  clinicianId: 'clinician-jordan',
  clinicianName: 'Dr. Jordan Synthetic',
  preferredName: 'Avery',
  presentingConcern: 'Synthetic anxiety and sleep concerns.',
  emergencyContactName: 'Synthetic Contact',
  emergencyContactPhone: '(555) 010-9999',
  insurance: {
    payer: 'Example Synthetic Health',
    memberId: 'SYNTH-MEMBER-001',
    groupNumber: 'SYNTH-GROUP-001',
    subscriberName: 'Avery Example',
  },
  consent: {
    version: 'synthetic-consent-v1',
    given: true,
    signedAt: '2026-12-29T12:00:00.000Z',
  },
};

test('accepts a complete synthetic intake with consent', () => {
  expect(validateIntakeConsent(validDetails)).toEqual([]);
});

test('reports every missing required text field', () => {
  const issues = validateIntakeConsent({
    ...validDetails,
    patientId: ' ',
    patientName: '',
    clinicianId: '',
    clinicianName: ' ',
    preferredName: '',
    presentingConcern: ' ',
    emergencyContactName: '',
    emergencyContactPhone: ' ',
    insurance: {
      payer: '',
      memberId: ' ',
      groupNumber: '',
      subscriberName: ' ',
    },
    consent: { ...validDetails.consent, version: ' ' },
  });

  expect(issues.map((issue) => issue.field)).toEqual([
    'patientId',
    'patientName',
    'clinicianId',
    'clinicianName',
    'preferredName',
    'presentingConcern',
    'emergencyContactName',
    'emergencyContactPhone',
    'insurance.payer',
    'insurance.memberId',
    'insurance.groupNumber',
    'insurance.subscriberName',
    'consent.version',
  ]);
});

test.each(['555-010', '555-CALL-NOW'])(
  'rejects the invalid emergency contact phone %s',
  (emergencyContactPhone) => {
    const issues = validateIntakeConsent({
      ...validDetails,
      emergencyContactPhone,
    });

    expect(issues).toEqual([
      {
        field: 'emergencyContactPhone',
        message: 'Enter a valid emergency contact phone with 10 to 15 digits.',
      },
    ]);
  },
);

test('requires affirmative consent before sign-off', () => {
  const issues = validateIntakeConsent({
    ...validDetails,
    consent: { ...validDetails.consent, given: false },
  });

  expect(issues).toEqual([
    {
      field: 'consent.given',
      message: 'Affirmative consent is required before sign-off.',
    },
  ]);
});
