import type {
  Appointment,
  AppointmentConflict,
  ConflictReason,
} from './types';

const activeStatuses = new Set<Appointment['status']>([
  'scheduled',
  'confirmed',
]);

export function isActiveAppointment(appointment: Appointment): boolean {
  return activeStatuses.has(appointment.status);
}

/** Return the exclusive end of an appointment as an ISO timestamp. */
export function appointmentEnd(appointment: Appointment): string {
  const start = Date.parse(appointment.start);
  if (!Number.isFinite(start)) {
    throw new Error(`Invalid appointment start: ${appointment.start}`);
  }
  if (!Number.isFinite(appointment.durationMinutes) || appointment.durationMinutes <= 0) {
    throw new Error(`Invalid appointment duration: ${appointment.durationMinutes}`);
  }
  return new Date(start + appointment.durationMinutes * 60_000).toISOString();
}

function overlaps(
  firstStart: number,
  firstEnd: number,
  secondStart: number,
  secondEnd: number,
): boolean {
  // Touching endpoints are allowed: one visit can end as the next begins.
  return firstStart < secondEnd && secondStart < firstEnd;
}

/**
 * Find active appointments that overlap the candidate for the same clinician
 * or patient. Cancelled, completed, and no-show appointments do not block time.
 */
export function findConflicts(
  appointments: readonly Appointment[],
  candidate: Appointment,
): AppointmentConflict[] {
  if (!isActiveAppointment(candidate)) {
    return [];
  }

  const candidateStart = Date.parse(candidate.start);
  const candidateEnd = Date.parse(appointmentEnd(candidate));
  if (!Number.isFinite(candidateStart)) {
    throw new Error(`Invalid appointment start: ${candidate.start}`);
  }

  return appointments
    .filter((other) => {
      if (other.id === candidate.id || !isActiveAppointment(other)) {
        return false;
      }
      const otherStart = Date.parse(other.start);
      const otherEnd = Date.parse(appointmentEnd(other));
      if (!Number.isFinite(otherStart)) {
        throw new Error(`Invalid appointment start: ${other.start}`);
      }
      if (!overlaps(candidateStart, candidateEnd, otherStart, otherEnd)) {
        return false;
      }
      return other.clinicianId === candidate.clinicianId || other.patientId === candidate.patientId;
    })
    .map((other): AppointmentConflict => {
      const reasons: ConflictReason[] = [];
      if (other.clinicianId === candidate.clinicianId) {
        reasons.push('clinician');
      }
      if (other.patientId === candidate.patientId) {
        reasons.push('patient');
      }
      return {
        appointmentId: candidate.id,
        conflictingAppointmentId: other.id,
        reasons,
        start: candidate.start,
        end: appointmentEnd(candidate),
      };
    })
    .sort((first, second) =>
      first.conflictingAppointmentId.localeCompare(second.conflictingAppointmentId),
    );
}

export function hasConflict(
  appointments: readonly Appointment[],
  candidate: Appointment,
): boolean {
  return findConflicts(appointments, candidate).length > 0;
}
