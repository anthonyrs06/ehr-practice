import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ScheduleView } from '../src/components/ScheduleView';
import {
  syntheticAppointments,
  syntheticClinicians,
  syntheticPatients,
  syntheticScheduleStart,
} from '../src/data/synthetic';

test('schedule view renders fourteen days and the synthetic appointments', () => {
  const html = renderToString(
    createElement(ScheduleView, {
      startDate: syntheticScheduleStart,
      appointments: syntheticAppointments,
      patients: syntheticPatients,
      clinicians: syntheticClinicians,
    }),
  );

  const days = [...html.matchAll(/dateTime="(\d{4}-\d{2}-\d{2})"/g)].map(
    (match) => match[1],
  );
  expect(days).toHaveLength(14);
  expect(days[0]).toBe('2026-12-28');
  expect(days[13]).toBe('2027-01-10');
  expect(html).toContain('Two-week schedule');
  expect(html).toContain('Avery Example');
  expect(html).toContain('Dr. Jordan Synthetic');
  expect(html).toContain('Follow-up');
});
