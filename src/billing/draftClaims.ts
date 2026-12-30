import type { ClaimDraft, SignedEncounter } from './types';

/** Map coding on a signed encounter to a local, unsubmitted claim draft. */
export function createClaimDraft(encounter: SignedEncounter): ClaimDraft {
  const diagnosisSequence = encounter.diagnoses.map((_, index) => index + 1);

  return {
    id: `claim-draft-${encounter.id}`,
    status: 'draft',
    encounterId: encounter.id,
    patientId: encounter.patientId,
    clinicianId: encounter.clinicianId,
    createdAt: encounter.signedAt,
    diagnoses: encounter.diagnoses.map((coding) => ({ ...coding })),
    lines: encounter.procedures.map((procedure, index) => ({
      sequence: index + 1,
      procedure: { ...procedure },
      diagnosisSequence: [...diagnosisSequence],
      units: 1,
    })),
  };
}
