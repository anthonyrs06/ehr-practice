export type AppointmentStatus =
  | 'scheduled'
  | 'confirmed'
  | 'cancelled'
  | 'completed'
  | 'no-show';

export type AppointmentKind = 'Intake' | 'Follow-up' | 'Check-in';

/** A local scheduling appointment. Timestamps are ISO 8601 strings. */
export interface Appointment {
  id: string;
  patientId: string;
  clinicianId: string;
  start: string;
  durationMinutes: number;
  kind: AppointmentKind;
  status: AppointmentStatus;
}

export type ConflictReason = 'clinician' | 'patient';

export interface AppointmentConflict {
  appointmentId: string;
  conflictingAppointmentId: string;
  reasons: ConflictReason[];
  start: string;
  end: string;
}

/** Explicit sign-off for a scheduling change. */
export interface ClinicianConfirmation {
  clinicianId: string;
  confirmedAt: string;
}

export type ReminderStatus = 'logged' | 'cancelled';

/** A local-only reminder log entry; generation never sends a message. */
export interface Reminder {
  id: string;
  appointmentId: string;
  patientId: string;
  clinicianId: string;
  scheduledFor: string;
  createdAt: string;
  status: ReminderStatus;
  channel: 'local';
  sent: false;
  message: string;
}

export interface ReminderGenerationOptions {
  now?: Date | string;
  leadTimesMinutes?: readonly number[];
  existingReminders?: readonly Reminder[];
}

export interface SchedulingPatient {
  id: string;
  name: string;
}

export interface SchedulingClinician {
  id: string;
  name: string;
}
