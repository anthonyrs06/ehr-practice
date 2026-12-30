export type CodingSystem = 'CPT' | 'ICD-10-CM';

export interface Coding {
  system: CodingSystem;
  code: string;
  display: string;
}

export interface Encounter {
  id: string;
  patientId: string;
  patientName: string;
  clinicianId: string;
  clinicianName: string;
  noteId: string;
  status: 'draft' | 'signed';
  start: string;
  end: string;
  signedAt?: string;
  diagnoses: Coding[];
  procedures: Coding[];
}

export interface SignedEncounter extends Omit<Encounter, 'status' | 'signedAt'> {
  status: 'signed';
  signedAt: string;
}

export interface ClaimLine {
  sequence: number;
  procedure: Coding;
  diagnosisSequence: number[];
  units: number;
}

export interface ClaimDraft {
  id: string;
  status: 'draft';
  encounterId: string;
  patientId: string;
  clinicianId: string;
  createdAt: string;
  diagnoses: Coding[];
  lines: ClaimLine[];
}
