import type { ClaimDraft } from './types';

export type MissingInformationCode =
  | 'missing-patient'
  | 'missing-encounter'
  | 'missing-clinician'
  | 'missing-diagnosis'
  | 'missing-procedure'
  | 'missing-diagnosis-link';

export interface BillingException {
  id: string;
  claimId: string;
  code: MissingInformationCode;
  message: string;
}

export function findMissingInformationExceptions(
  claim: ClaimDraft,
): BillingException[] {
  const exceptions: BillingException[] = [];

  if (!claim.patientId.trim()) {
    exceptions.push({
      id: `${claim.id}:missing-patient`,
      claimId: claim.id,
      code: 'missing-patient',
      message: 'No patient is linked to this draft claim.',
    });
  }

  if (!claim.encounterId.trim()) {
    exceptions.push({
      id: `${claim.id}:missing-encounter`,
      claimId: claim.id,
      code: 'missing-encounter',
      message: 'No encounter is linked to this draft claim.',
    });
  }

  if (!claim.clinicianId.trim()) {
    exceptions.push({
      id: `${claim.id}:missing-clinician`,
      claimId: claim.id,
      code: 'missing-clinician',
      message: 'No clinician is linked to this draft claim.',
    });
  }

  if (claim.diagnoses.length === 0) {
    exceptions.push({
      id: `${claim.id}:missing-diagnosis`,
      claimId: claim.id,
      code: 'missing-diagnosis',
      message: 'No diagnosis codes are attached to this draft claim.',
    });
  }

  if (claim.lines.length === 0) {
    exceptions.push({
      id: `${claim.id}:missing-procedure`,
      claimId: claim.id,
      code: 'missing-procedure',
      message: 'No procedure lines are attached to this draft claim.',
    });
  }

  if (
    claim.diagnoses.length > 0 &&
    claim.lines.some((line) => line.diagnosisSequence.length === 0)
  ) {
    exceptions.push({
      id: `${claim.id}:missing-diagnosis-link`,
      claimId: claim.id,
      code: 'missing-diagnosis-link',
      message: 'A procedure line has no diagnosis link.',
    });
  }

  return exceptions;
}
