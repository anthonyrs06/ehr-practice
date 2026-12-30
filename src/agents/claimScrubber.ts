export interface ClaimDraft {
  claimId: string;
  patientId: string;
  encounterId: string;
  providerId: string;
  serviceDate: string;
  diagnosisCode: string;
  procedureCode: string;
  units: number;
  chargeAmount: number;
  notes?: string;
}

export type ClaimInput = Partial<ClaimDraft> & Record<string, unknown>;
export type ScrubbedClaim = Record<string, unknown>;

const identifierKeys = new Set([
  'address',
  'accountnumber',
  'dateofbirth',
  'dob',
  'email',
  'emailaddress',
  'firstname',
  'fullname',
  'lastname',
  'memberid',
  'mrn',
  'name',
  'patientaddress',
  'patientdob',
  'patientemail',
  'patientfirstname',
  'patientlastname',
  'patientname',
  'patientphone',
  'patientssn',
  'phonenumber',
  'phone',
  'policynumber',
  'ssn',
  'socialsecuritynumber',
  'streetaddress',
  'subscriberid',
]);

function normalizeKey(key: string): string {
  return key.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

function sanitizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item));
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !identifierKeys.has(normalizeKey(key)))
        .map(([key, child]) => [key, sanitizeValue(child)]),
    );
  }
  return value;
}

/** Return a deep copy with common patient and insurance identifier fields removed. */
export function sanitizeClaim(input: ClaimInput): ScrubbedClaim {
  return sanitizeValue(input) as ScrubbedClaim;
}
