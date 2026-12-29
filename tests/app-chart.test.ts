import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { App } from '../src/App';

test('application shell includes the synthetic chart, schedule, and note editor', () => {
  const html = renderToString(createElement(App));

  expect(html).toContain('Practice OS');
  expect(html).toContain('Synthetic patients');
  expect(html).toContain('Chart for Avery Example');
  expect(html).toContain('Two-week schedule');
  expect(html).toContain('SOAP/DAP note editor');
  expect(html).toContain('Synthetic data only');
});
