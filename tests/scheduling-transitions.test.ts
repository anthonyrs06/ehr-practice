import { expect, test } from 'vitest';
import {
  InvalidTransitionError,
  rescheduleAppointment,
  transitionAppointmentStatus,
} from '../src/scheduling/transitions';
import type { Appointment, ClinicianConfirmation } from '../src/scheduling/types';

const confirmation: ClinicianConfirmation = {
  clinicianId: 'synthetic-clinician-1',
  confirmedAt: '2027-01-09T12:00:00.000Z',
};

function appointment(overrides: Partial<Appointment> = {}): Appointment {
  return {
    id: 'synthetic-appointment-1',
    patientId: 'synthetic-patient-1',
    clinicianId: 'synthetic-clinician-1',
    start: '2027-01-10T09:00:00.000Z',
    durationMinutes: 60,
    kind: 'Follow-up',
    status: 'scheduled',
    ...overrides,
  };
}

test('rejects an invalid status transition', () => {
  const completed = appointment({ status: 'completed' });

  expect(() =>
    transitionAppointmentStatus(completed, 'scheduled', confirmation),
  ).toThrow(InvalidTransitionError);
});

test('requires confirmation from the appointment clinician', () => {
  expect(() =>
    rescheduleAppointment(
      appointment(),
      '2027-01-11T09:00:00.000Z',
      { ...confirmation, clinicianId: 'synthetic-clinician-2' },
    ),
  ).toThrow(/confirmation/i);
});

test('reschedules without mutating the original appointment', () => {
  const original = appointment();
  const rescheduled = rescheduleAppointment(
    original,
    '2027-01-11T09:00:00.000Z',
    confirmation,
    45,
  );

  expect(rescheduled).toEqual({
    ...original,
    start: '2027-01-11T09:00:00.000Z',
    durationMinutes: 45,
  });
  expect(original.start).toBe('2027-01-10T09:00:00.000Z');
});

test('allows a scheduled appointment to be confirmed', () => {
  expect(
    transitionAppointmentStatus(appointment(), 'confirmed', confirmation).status,
  ).toBe('confirmed');
});
