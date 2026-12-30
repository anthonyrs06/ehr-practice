import { appointmentEnd } from './conflicts';
import type {
  Appointment,
  AppointmentStatus,
  ClinicianConfirmation,
} from './types';

const allowedTransitions: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  scheduled: ['confirmed', 'cancelled', 'completed', 'no-show'],
  confirmed: ['cancelled', 'completed', 'no-show'],
  cancelled: [],
  completed: [],
  'no-show': [],
};

export class InvalidTransitionError extends Error {
  constructor(from: AppointmentStatus, to: AppointmentStatus) {
    super(`Invalid appointment status transition: ${from} -> ${to}`);
    this.name = 'InvalidTransitionError';
  }
}

export function canTransition(
  from: AppointmentStatus,
  to: AppointmentStatus,
): boolean {
  return allowedTransitions[from].includes(to);
}

function requireClinicianConfirmation(
  appointment: Appointment,
  confirmation: ClinicianConfirmation,
): void {
  if (
    !confirmation ||
    confirmation.clinicianId !== appointment.clinicianId ||
    !Number.isFinite(Date.parse(confirmation.confirmedAt))
  ) {
    throw new Error('A matching clinician confirmation with a valid timestamp is required.');
  }
}

export function transitionAppointmentStatus(
  appointment: Appointment,
  nextStatus: AppointmentStatus,
  confirmation: ClinicianConfirmation,
): Appointment {
  if (!canTransition(appointment.status, nextStatus)) {
    throw new InvalidTransitionError(appointment.status, nextStatus);
  }
  requireClinicianConfirmation(appointment, confirmation);
  return { ...appointment, status: nextStatus };
}

/** Reschedule an active appointment only after explicit clinician sign-off. */
export function rescheduleAppointment(
  appointment: Appointment,
  nextStart: string,
  confirmation: ClinicianConfirmation,
  durationMinutes = appointment.durationMinutes,
): Appointment {
  if (appointment.status !== 'scheduled' && appointment.status !== 'confirmed') {
    throw new InvalidTransitionError(appointment.status, appointment.status);
  }
  requireClinicianConfirmation(appointment, confirmation);

  const start = Date.parse(nextStart);
  if (!Number.isFinite(start)) {
    throw new Error(`Invalid appointment start: ${nextStart}`);
  }
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    throw new Error(`Invalid appointment duration: ${durationMinutes}`);
  }

  const rescheduled = {
    ...appointment,
    start: new Date(start).toISOString(),
    durationMinutes,
  };
  // Validate the complete interval before returning the new value.
  appointmentEnd(rescheduled);
  return rescheduled;
}
