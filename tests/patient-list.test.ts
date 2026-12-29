import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { PatientList } from '../src/components/PatientList';
import { syntheticPatients } from '../src/data/synthetic';

test('patient list renders all synthetic patients and marks the selected patient', () => {
  const html = renderToString(
    createElement(PatientList, {
      patients: syntheticPatients,
      selectedPatientId: syntheticPatients[0].id,
    }),
  );

  expect(html).toContain('Synthetic patients');
  expect(html.match(/<li/g)).toHaveLength(5);
  for (const patient of syntheticPatients) {
    expect(html).toContain(patient.name);
  }
  expect(html).toContain('aria-current="page"');
});
