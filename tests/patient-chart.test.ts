import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { PatientChart } from '../src/components/PatientChart';
import {
  syntheticMedications,
  syntheticNotes,
  syntheticPatients,
  syntheticProblems,
} from '../src/data/synthetic';

test('patient chart renders demographics, problems, medications, and the notes timeline', () => {
  const patient = syntheticPatients[0];
  const html = renderToString(
    createElement(PatientChart, {
      patient,
      problems: syntheticProblems,
      medications: syntheticMedications,
      notes: syntheticNotes,
    }),
  );

  expect(html).toContain('Demographics');
  expect(html).toContain(patient.dateOfBirth);
  expect(html).toContain('Problems');
  expect(html).toContain('Generalized anxiety disorder');
  expect(html).toContain('Medications');
  expect(html).toContain('Sertraline');
  expect(html).toContain('Notes timeline');
  expect(html).toContain('Initial assessment');
  expect(html).toContain('Signed');
  expect(html).toContain('Unsigned');
  expect(html).not.toContain('Other patient problem');
});
