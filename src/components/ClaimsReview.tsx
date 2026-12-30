import type { ClaimDraft } from '../billing/types';

interface ClaimsReviewProps {
  claims: ClaimDraft[];
  onApprove?: (claim: ClaimDraft) => void;
}

export function ClaimsReview({ claims, onApprove }: ClaimsReviewProps) {
  return (
    <section className="claims-review" aria-labelledby="claims-review-heading">
      <h2 id="claims-review-heading">Claims review</h2>
      <p role="status">No billing submitted.</p>
      {claims.map((claim) => (
        <article key={claim.id} aria-label={`Claim ${claim.id}`}>
          <h3>{claim.id}</h3>
          <p>Encounter: {claim.encounterId}</p>
          <p>Patient: {claim.patientId}</p>
          <p>Clinician: {claim.clinicianId}</p>
          <button
            type="button"
            disabled={!onApprove}
            onClick={() => onApprove?.(claim)}
          >
            Approve claim
          </button>
        </article>
      ))}
    </section>
  );
}
