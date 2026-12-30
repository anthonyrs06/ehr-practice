export interface InsuranceDetails {
  payer: string;
  memberId: string;
  groupNumber: string;
  subscriberName: string;
}

export interface ConsentDetails {
  version: string;
  given: boolean;
  signedAt: string;
}

export interface IntakeConsentDetails {
  patientId: string;
  patientName: string;
  clinicianId: string;
  clinicianName: string;
  preferredName: string;
  presentingConcern: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  insurance: InsuranceDetails;
  consent: ConsentDetails;
}

export interface ValidationIssue {
  field: string;
  message: string;
}

export function validateIntakeConsent(details: IntakeConsentDetails): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const requiredFields = [
    ['patientId', details.patientId, 'Patient ID'],
    ['patientName', details.patientName, 'Patient name'],
    ['clinicianId', details.clinicianId, 'Clinician ID'],
    ['clinicianName', details.clinicianName, 'Clinician name'],
    ['preferredName', details.preferredName, 'Preferred name'],
    ['presentingConcern', details.presentingConcern, 'Presenting concern'],
    ['emergencyContactName', details.emergencyContactName, 'Emergency contact name'],
    ['emergencyContactPhone', details.emergencyContactPhone, 'Emergency contact phone'],
    ['insurance.payer', details.insurance.payer, 'Insurance payer'],
    ['insurance.memberId', details.insurance.memberId, 'Insurance member ID'],
    ['insurance.groupNumber', details.insurance.groupNumber, 'Insurance group number'],
    ['insurance.subscriberName', details.insurance.subscriberName, 'Insurance subscriber name'],
    ['consent.version', details.consent.version, 'Consent version'],
  ] as const;

  for (const [field, value, label] of requiredFields) {
    if (!value.trim()) {
      issues.push({ field, message: `${label} is required.` });
    }
  }

  if (!details.consent.given) {
    issues.push({
      field: 'consent.given',
      message: 'Affirmative consent is required before sign-off.',
    });
  }

  const phone = details.emergencyContactPhone.trim();
  const phoneDigits = phone.replace(/\D/g, '');
  if (phone && (!/^[+()\d\s.-]+$/.test(phone) || phoneDigits.length < 10 || phoneDigits.length > 15)) {
    issues.push({
      field: 'emergencyContactPhone',
      message: 'Enter a valid emergency contact phone with 10 to 15 digits.',
    });
  }
  return issues;
}
