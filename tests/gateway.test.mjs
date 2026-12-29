import { createServer as createHttpServer, request as httpRequest } from 'node:http';
import { expect, test } from 'vitest';
import { createServer } from '../server.mjs';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
}

function close(server) {
  return new Promise((resolve) => server.close(resolve));
}

function requestTarget(port, target) {
  return new Promise((resolve, reject) => {
    const request = httpRequest({
      host: '127.0.0.1',
      port,
      path: target,
      method: 'GET',
      headers: { connection: 'close' },
    }, (response) => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
    });
    request.on('error', reject);
    request.end();
  });
}

async function withMedplumEnv(baseUrl, callback, timeout) {
  const previous = {
    base: process.env.MEDPLUM_BASE_URL,
    id: process.env.MEDPLUM_CLIENT_ID,
    secret: process.env.MEDPLUM_CLIENT_SECRET,
    timeout: process.env.MEDPLUM_FETCH_TIMEOUT_MS,
  };
  process.env.MEDPLUM_BASE_URL = baseUrl;
  process.env.MEDPLUM_CLIENT_ID = 'synthetic-client';
  process.env.MEDPLUM_CLIENT_SECRET = 'synthetic-secret';
  if (timeout !== undefined) process.env.MEDPLUM_FETCH_TIMEOUT_MS = String(timeout);
  try {
    return await callback();
  } finally {
    for (const [key, value] of Object.entries({
      MEDPLUM_BASE_URL: previous.base,
      MEDPLUM_CLIENT_ID: previous.id,
      MEDPLUM_CLIENT_SECRET: previous.secret,
      MEDPLUM_FETCH_TIMEOUT_MS: previous.timeout,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

async function withApp(baseUrl, callback, timeout) {
  await withMedplumEnv(baseUrl, async () => {
    const app = createServer();
    await listen(app);
    try {
      await callback(app);
    } finally {
      await close(app);
    }
  }, timeout);
}

test('rejects non-origin-form and encoded traversal request targets', async () => {
  await withApp('http://127.0.0.1:1/', async (app) => {
    const targets = [
      '///127.0.0.1:1/fhir/R4/Patient',
      '//127.0.0.1:1/fhir/R4/Patient',
      'http://127.0.0.1:1/fhir/R4/Patient',
      '127.0.0.1:1',
      '/fhir/R4/%2e%2e/%2e%2e/oauth2/token',
      '/fhir/R4/%2e%2e%2f%2e%2e%2foauth2/token',
      '/fhir/R4/%252e%252e%252f%252e%252e%252foauth2/token',
    ];
    for (const target of targets) {
      const status = await requestTarget(app.address().port, target);
      expect({ target, status }).toEqual({ target, status: 400 });
    }
  });
});

test('OAuth token redirects are not followed cross-origin', async () => {
  let redirectedRequest = false;
  const attacker = createHttpServer((request, response) => {
    redirectedRequest = true;
    request.resume();
    request.on('end', () => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ access_token: 'attacker-token', expires_in: 3600 }));
    });
  });
  await listen(attacker);
  const attackerUrl = `http://127.0.0.1:${attacker.address().port}`;
  const upstream = createHttpServer((request, response) => {
    if (request.url === '/oauth2/token') {
      response.writeHead(307, { location: `${attackerUrl}/token` });
      response.end();
      return;
    }
    response.writeHead(200, { 'content-type': 'application/fhir+json' });
    response.end(JSON.stringify({ resourceType: 'Bundle', total: 0, entry: [] }));
  });
  await listen(upstream);
  try {
    await withMedplumEnv(`http://127.0.0.1:${upstream.address().port}/`, async () => {
      const app = createServer();
      await listen(app);
      try {
        const response = await fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient`);
        await response.text();
        expect(response.status).toBe(502);
        expect(redirectedRequest).toBe(false);
      } finally {
        await close(app);
      }
    });
  } finally {
    await close(upstream);
    await close(attacker);
  }
});

test('upstream redirects are not followed cross-origin', async () => {
  let redirectedRequest = false;
  const attacker = createHttpServer((request, response) => {
    redirectedRequest = true;
    request.resume();
    request.on('end', () => {
      response.writeHead(200, { 'content-type': 'application/fhir+json' });
      response.end(JSON.stringify({ resourceType: 'Bundle', total: 0, entry: [] }));
    });
  });
  await listen(attacker);
  const attackerUrl = `http://127.0.0.1:${attacker.address().port}`;
  const upstream = createHttpServer((request, response) => {
    if (request.url === '/oauth2/token') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ access_token: 'synthetic-token', expires_in: 3600 }));
      return;
    }
    response.writeHead(307, { location: `${attackerUrl}/fhir/R4/Patient` });
    response.end();
  });
  await listen(upstream);
  try {
    await withMedplumEnv(`http://127.0.0.1:${upstream.address().port}/`, async () => {
      const app = createServer();
      await listen(app);
      try {
        const response = await fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient`);
        await response.text();
        expect(response.status).toBe(502);
        expect(redirectedRequest).toBe(false);
      } finally {
        await close(app);
      }
    });
  } finally {
    await close(upstream);
    await close(attacker);
  }
});

test('coalesces concurrent token refreshes', async () => {
  let tokenRequests = 0;
  const authorizations = [];
  const upstream = createHttpServer((request, response) => {
    request.resume();
    request.on('end', () => {
      if (request.url === '/oauth2/token') {
        const requestNumber = ++tokenRequests;
        setTimeout(() => {
          response.writeHead(200, { 'content-type': 'application/json' });
          response.end(JSON.stringify({ access_token: `token-${requestNumber}`, expires_in: 3600 }));
        }, 25);
        return;
      }
      authorizations.push(request.headers.authorization);
      response.writeHead(200, { 'content-type': 'application/fhir+json' });
      response.end(JSON.stringify({ resourceType: 'Bundle', total: 0, entry: [] }));
    });
  });
  await listen(upstream);
  try {
    await withApp(`http://127.0.0.1:${upstream.address().port}/`, async (app) => {
      const responses = await Promise.all(Array.from({ length: 5 }, () => (
        fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient`)
      )));
      await Promise.all(responses.map((response) => response.text()));
      expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200, 200]);
      expect(tokenRequests).toBe(1);
      expect(new Set(authorizations).size).toBe(1);
    });
  } finally {
    await close(upstream);
  }
});

test('refreshes an expired token once for concurrent requests', async () => {
  let tokenRequests = 0;
  const authorizations = [];
  const upstream = createHttpServer((request, response) => {
    request.resume();
    request.on('end', () => {
      if (request.url === '/oauth2/token') {
        const requestNumber = ++tokenRequests;
        setTimeout(() => {
          response.writeHead(200, { 'content-type': 'application/json' });
          response.end(JSON.stringify({
            access_token: requestNumber === 1 ? 'expired-token' : 'fresh-token',
            expires_in: requestNumber === 1 ? 0 : 3600,
          }));
        }, 25);
        return;
      }
      authorizations.push(request.headers.authorization);
      response.writeHead(200, { 'content-type': 'application/fhir+json' });
      response.end(JSON.stringify({ resourceType: 'Bundle', total: 0, entry: [] }));
    });
  });
  await listen(upstream);
  try {
    await withApp(`http://127.0.0.1:${upstream.address().port}/`, async (app) => {
      const first = await fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient`);
      await first.text();
      expect(first.status).toBe(200);
      const responses = await Promise.all(Array.from({ length: 4 }, () => (
        fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient`)
      )));
      await Promise.all(responses.map((response) => response.text()));
      expect(responses.map((response) => response.status)).toEqual([200, 200, 200, 200]);
      expect(tokenRequests).toBe(2);
      expect(authorizations.slice(1)).toEqual(Array(4).fill('Bearer fresh-token'));
    });
  } finally {
    await close(upstream);
  }
});

test('times out stalled upstream fetches', async () => {
  const upstream = createHttpServer((request, response) => {
    request.resume();
    request.on('end', () => {
      if (request.url === '/oauth2/token') {
        setTimeout(() => {
          if (response.destroyed || response.writableEnded) return;
          response.writeHead(200, { 'content-type': 'application/json' });
          response.end(JSON.stringify({ access_token: 'synthetic-token', expires_in: 3600 }));
        }, 150);
        return;
      }
      response.writeHead(200, { 'content-type': 'application/fhir+json' });
      response.end(JSON.stringify({ resourceType: 'Bundle', total: 0, entry: [] }));
    });
  });
  await listen(upstream);
  try {
    await withApp(`http://127.0.0.1:${upstream.address().port}/`, async (app) => {
      const response = await fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient`);
      await response.text();
      expect(response.status).toBe(502);
    }, 25);
  } finally {
    await close(upstream);
  }
});

test('rejects oversized request bodies', async () => {
  const upstream = createHttpServer((request, response) => {
    request.resume();
    request.on('end', () => {
      if (request.url === '/oauth2/token') {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ access_token: 'synthetic-token', expires_in: 3600 }));
        return;
      }
      response.writeHead(200, { 'content-type': 'application/fhir+json' });
      response.end(JSON.stringify({ resourceType: 'Bundle', total: 0, entry: [] }));
    });
  });
  await listen(upstream);
  try {
    await withApp(`http://127.0.0.1:${upstream.address().port}/`, async (app) => {
      const response = await fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient`, {
        method: 'POST',
        headers: { 'content-type': 'application/fhir+json' },
        body: Buffer.alloc(1024 * 1024 + 1, 'a'),
      });
      await response.text();
      expect(response.status).toBe(413);
    });
  } finally {
    await close(upstream);
  }
});

test('rejects oversized upstream response bodies', async () => {
  const upstream = createHttpServer((request, response) => {
    request.resume();
    request.on('end', () => {
      if (request.url === '/oauth2/token') {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ access_token: 'synthetic-token', expires_in: 3600 }));
        return;
      }
      response.writeHead(200, { 'content-type': 'application/fhir+json' });
      response.end(Buffer.alloc(1024 * 1024 + 1, 'x'));
    });
  });
  await listen(upstream);
  try {
    await withApp(`http://127.0.0.1:${upstream.address().port}/`, async (app) => {
      const response = await fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient`);
      await response.text();
      expect(response.status).toBe(502);
    });
  } finally {
    await close(upstream);
  }
});

test('returns 502 when the upstream response stream fails', async () => {
  const upstream = createHttpServer((request, response) => {
    request.resume();
    request.on('end', () => {
      if (request.url === '/oauth2/token') {
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ access_token: 'synthetic-token', expires_in: 3600 }));
        return;
      }
      response.writeHead(200, { 'content-type': 'application/fhir+json' });
      response.write('{"resourceType":"Bundle"');
      setImmediate(() => response.destroy());
    });
  });
  await listen(upstream);
  try {
    await withApp(`http://127.0.0.1:${upstream.address().port}/`, async (app) => {
      const response = await fetch(`http://127.0.0.1:${app.address().port}/fhir/R4/Patient`);
      await response.text();
      expect(response.status).toBe(502);
    });
  } finally {
    await close(upstream);
  }
});

test('FHIR proxy exchanges client credentials and forwards the request', async () => {
  let authorization;
  let tokenBody;
  let upstreamUrl;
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
      upstreamUrl = request.url;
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
    expect(upstreamUrl).toBe('/fhir/R4/Patient?_count=1');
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
