import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { App } from '../src/App';

test('application shell renders the Practice OS title', () => {
  expect(renderToString(createElement(App))).toContain('Practice OS');
});
