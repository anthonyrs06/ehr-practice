import { request as httpRequest } from 'node:http';
import { expect, test } from 'vitest';
import { createServer } from '../server.mjs';

test('health endpoint returns a successful JSON response', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    const response = await fetch(`http://127.0.0.1:${address.port}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok', service: 'practice-os' });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('malformed percent-encoded URLs return 400 instead of crashing', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    const status = await new Promise((resolve, reject) => {
      const request = httpRequest({
        host: '127.0.0.1',
        port: address.port,
        path: '/%E0%A4%A',
        method: 'GET',
      }, (response) => {
        response.resume();
        response.on('end', () => resolve(response.statusCode));
      });
      request.on('error', reject);
      request.end();
    });
    expect(status).toBe(400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('non-GET health requests return 405', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    const status = await new Promise((resolve, reject) => {
      const request = httpRequest({
        host: '127.0.0.1',
        port: address.port,
        path: '/health',
        method: 'POST',
      }, (response) => {
        response.resume();
        response.on('end', () => resolve(response.statusCode));
      });
      request.on('error', reject);
      request.end();
    });
    expect(status).toBe(405);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
