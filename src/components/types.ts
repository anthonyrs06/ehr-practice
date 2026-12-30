export interface Patient {
  id: string;
  name: string;
  dateOfBirth: string;
  sex: string;
  pronouns: string;
  phone: string;
  email: string;
  address: string;
}

export interface Problem {
  id: string;
  patientId: string;
  description: string;
  status: 'active' | 'resolved';
  onsetDate?: string;
}

export interface Medication {
  id: string;
  patientId: string;
  name: string;
  dose: string;
  frequency: string;
  status: 'active' | 'discontinued';
}

export interface ChartNote {
  id: string;
  /** True only for a client-generated draft; server ids are not inferred from their spelling. */
  isLocal?: boolean;
  patientId: string;
  encounterId?: string;
  template: 'SOAP' | 'DAP';
  content: string;
  status: 'unsigned' | 'signed';
  author: string;
  createdAt: string;
  signedAt?: string;
}

export interface NoteEditorDraft {
  id: string;
  isLocal?: boolean;
  template: ChartNote['template'];
  content: string;
  createdAt: string;
}

export interface Clinician {
  id: string;
  name: string;
  role: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  clinicianId: string;
  start: string;
  durationMinutes: number;
  kind: 'Intake' | 'Follow-up' | 'Check-in';
}
