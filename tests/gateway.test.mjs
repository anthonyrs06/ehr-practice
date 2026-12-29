import { createServer as createHttpServer } from 'node:http';
import { expect, test } from 'vitest';
import { createServer } from '../server.mjs';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

test('FHIR proxy exchanges client credentials and forwards the request', async () => {
  let authorization;
  let tokenBody;
  const upstream = createHttpServer((request, response) => {
    if (request.url === '/oauth2/token') {
      let body = '';
      request.on('data', (chunk) => { body += chunk; });
      request.on('end', () => {
        tokenBody = body;
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ access_token: 'synthetic-token', expires_in: 3600 }));
      });
      return;
    }
    if (request.url.startsWith('/fhir/R4/Patient')) {
      authorization = request.headers.authorization;
      response.writeHead(200, { 'content-type': 'application/fhir+json' });
      response.end(JSON.stringify({ resourceType: 'Bundle', total: 0, entry: [] }));
      return;
    }
    response.writeHead(404);
    response.end();
  });
  await listen(upstream);
  const upstreamPort = upstream.address().port;
  const previous = {
    base: process.env.MEDPLUM_BASE_URL,
    id: process.env.MEDPLUM_CLIENT_ID,
    secret: process.env.MEDPLUM_CLIENT_SECRET,
  };
  process.env.MEDPLUM_BASE_URL = `http://127.0.0.1:${upstreamPort}/`;
  process.env.MEDPLUM_CLIENT_ID = 'synthetic-client';
  process.env.MEDPLUM_CLIENT_SECRET = 'synthetic-secret';
  const app = createServer();
  await listen(app);
  try {
    const response = await fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient?_count=1`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ resourceType: 'Bundle', total: 0 });
    expect(authorization).toBe('Bearer synthetic-token');
    expect(tokenBody).toContain('grant_type=client_credentials');
    expect(tokenBody).toContain('client_id=synthetic-client');
  } finally {
    await close(app);
    await close(upstream);
    for (const [key, value] of Object.entries({ MEDPLUM_BASE_URL: previous.base, MEDPLUM_CLIENT_ID: previous.id, MEDPLUM_CLIENT_SECRET: previous.secret })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
