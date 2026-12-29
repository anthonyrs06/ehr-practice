import { expect, test } from 'vitest';
import config from '../vite.config';

test('development server proxies FHIR requests to the local gateway', () => {
  expect(config.server?.proxy).toMatchObject({
    '/fhir': { target: 'http://127.0.0.1:8080' },
  });
});
