import type { Appointment, ChartNote, Clinician, Medication, Patient, Problem } from '../components/types';

export interface FhirResource {
  resourceType: string;
  id?: string;
  [key: string]: unknown;
}

export interface FhirBundle {
  resourceType: 'Bundle';
  type?: string;
  total?: number;
  link?: Array<{ relation?: string; url?: string }>;
  entry?: Array<{ resource?: FhirResource }>;
}

export interface PatientChartData {
  patient: Patient;
  problems: Problem[];
  medications: Medication[];
  notes: ChartNote[];
  appointments: Appointment[];
}

export interface WorkspaceData {
  patients: Patient[];
  problems: Problem[];
  medications: Medication[];
  notes: ChartNote[];
  appointments: Appointment[];
  clinicians: Clinician[];
}

export interface ChartApi {
  loadWorkspace(): Promise<WorkspaceData>;
  loadPatientChart(patientId: string): Promise<PatientChartData>;
  saveNote(note: ChartNote): Promise<ChartNote>;
  signNote(note: ChartNote): Promise<ChartNote>;
}
