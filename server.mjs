import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const distRoot = resolve(fileURLToPath(new URL('./dist/', import.meta.url)));
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function loadEnvFile() {
  const envPath = resolve(fileURLToPath(new URL('./', import.meta.url)), '.env');
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

loadEnvFile();

export function createServer() {
  const state = { token: undefined };
  return createHttpServer((request, response) => {
    void handleRequest(request, response, state).catch(() => {
      if (!response.headersSent) {
        response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      }
      response.end('Bad request');
    });
  });
}

async function handleRequest(request, response, state) {
  const url = new URL(request.url ?? '/', 'http://localhost');

  if (url.pathname.startsWith('/fhir/R4/')) {
    await handleFhirProxy(request, response, state);
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { allow: 'GET, HEAD' });
    response.end();
    return;
  }

  if (url.pathname === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ status: 'ok', service: 'practice-os' }));
    return;
  }

  const pathname = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const filePath = resolve(distRoot, `.${pathname}`);
  if (filePath !== distRoot && !filePath.startsWith(`${distRoot}${sep}`)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  try {
    const body = await readFile(filePath);
    response.writeHead(200, {
      'content-type': contentTypes[extname(filePath)] ?? 'application/octet-stream',
    });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch {
    response.writeHead(404);
    response.end('Not found');
  }
}

function medplumBaseUrl() {
  const baseUrl = process.env.MEDPLUM_BASE_URL ?? 'http://127.0.0.1:8103/';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

async function getAccessToken(state) {
  if (state.token && state.token.expiresAt > Date.now()) return state.token.value;
  const clientId = process.env.MEDPLUM_CLIENT_ID;
  const clientSecret = process.env.MEDPLUM_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('Medplum client credentials are not configured');

  const response = await fetch(new URL('oauth2/token', medplumBaseUrl()), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  if (!response.ok) throw new Error(`Medplum token request failed with ${response.status}`);
  const tokens = await response.json();
  if (!tokens.access_token) throw new Error('Medplum token response did not include an access token');
  const expiresIn = Number(tokens.expires_in ?? 3600);
  state.token = {
    value: tokens.access_token,
    expiresAt: Date.now() + Math.max(expiresIn - 60, 0) * 1000,
  };
  return state.token.value;
}

async function handleFhirProxy(request, response, state) {
  try {
    const token = await getAccessToken(state);
    const target = new URL(request.url.slice(1), medplumBaseUrl());
    const headers = {
      accept: request.headers.accept ?? 'application/fhir+json',
      authorization: `Bearer ${token}`,
    };
    if (request.headers['content-type']) headers['content-type'] = request.headers['content-type'];

    let body;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      body = Buffer.concat(chunks);
    }

    const upstream = await fetch(target, { method: request.method, headers, body });
    response.writeHead(upstream.status, {
      'content-type': upstream.headers.get('content-type') ?? 'application/fhir+json',
    });
    const responseBody = Buffer.from(await upstream.arrayBuffer());
    response.end(request.method === 'HEAD' ? undefined : responseBody);
  } catch {
    if (!response.headersSent) {
      response.writeHead(502, { 'content-type': 'application/json; charset=utf-8' });
    }
    response.end(JSON.stringify({ error: 'Medplum upstream unavailable' }));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 5173);
  createServer().listen(port, '127.0.0.1', () => {
    console.log(`Practice OS listening on http://127.0.0.1:${port}`);
  });
}
