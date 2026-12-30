import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { App } from '../src/App';

test('application shell renders the FHIR loading state and schedule during SSR', () => {
  const html = renderToString(createElement(App));

  expect(html).toContain('Practice OS');
  expect(html).toContain('Synthetic patients');
  expect(html).toContain('Loading synthetic patients');
  expect(html).toContain('Two-week schedule');
  expect(html).toContain('Synthetic data only');
});
