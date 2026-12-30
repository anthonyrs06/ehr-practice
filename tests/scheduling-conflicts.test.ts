import { expect, test } from 'vitest';
import { findConflicts, hasConflict } from '../src/scheduling/conflicts';
import type { Appointment } from '../src/scheduling/types';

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

test('detects an overlap for the same clinician', () => {
  const existing = appointment();
  const candidate = appointment({
    id: 'synthetic-appointment-2',
    patientId: 'synthetic-patient-2',
    start: '2027-01-10T09:30:00.000Z',
    durationMinutes: 30,
  });

  const conflicts = findConflicts([existing], candidate);

  expect(conflicts).toHaveLength(1);
  expect(conflicts[0]).toMatchObject({
    conflictingAppointmentId: existing.id,
    reasons: ['clinician'],
  });
  expect(hasConflict([existing], candidate)).toBe(true);
});

test('allows back-to-back visits and ignores unrelated overlaps', () => {
  const existing = appointment();
  const next = appointment({
    id: 'synthetic-appointment-2',
    patientId: 'synthetic-patient-2',
    clinicianId: 'synthetic-clinician-2',
    start: '2027-01-10T10:00:00.000Z',
  });

  expect(findConflicts([existing], next)).toEqual([]);

  const unrelatedOverlap = appointment({
    id: 'synthetic-appointment-3',
    patientId: 'synthetic-patient-2',
    clinicianId: 'synthetic-clinician-2',
    start: '2027-01-10T09:30:00.000Z',
  });
  expect(findConflicts([existing], unrelatedOverlap)).toEqual([]);
});

test('detects patient conflicts and ignores inactive appointments', () => {
  const existing = appointment({ status: 'cancelled' });
  const candidate = appointment({
    id: 'synthetic-appointment-2',
    start: '2027-01-10T09:30:00.000Z',
  });
  expect(findConflicts([existing], candidate)).toEqual([]);

  const active = appointment({ id: 'synthetic-appointment-3' });
  const patientConflict = appointment({
    id: 'synthetic-appointment-4',
    clinicianId: 'synthetic-clinician-2',
    start: '2027-01-10T09:30:00.000Z',
  });
  expect(findConflicts([active], patientConflict)[0]?.reasons).toEqual(['patient']);
  expect(findConflicts([active], { ...patientConflict, status: 'cancelled' })).toEqual([]);
});
