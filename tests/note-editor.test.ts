import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { NoteEditor } from '../src/components/NoteEditor';

test('note editor renders the patient, template, content, and clinical actions', () => {
  const html = renderToString(
    createElement(NoteEditor, {
      patientId: 'patient-avery-example',
      patientName: 'Avery Example',
      encounterId: 'encounter-1',
      author: 'Dr. Jordan Synthetic',
      initialTemplate: 'SOAP',
      initialContent: 'S: Synthetic patient report',
    }),
  );

  expect(html).toContain('SOAP/DAP note editor');
  expect(html).toContain('Avery Example');
  expect(html).toContain('Note template');
  expect(html).toContain('Note content');
  expect(html).toContain('S: Synthetic patient report');
  expect(html).toContain('Save unsigned');
  expect(html).toContain('Sign note');
  expect(html).toContain('Unsaved draft');
});
