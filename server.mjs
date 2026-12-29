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
const MAX_BODY_BYTES = 1024 * 1024;
const DEFAULT_FETCH_TIMEOUT_MS = 10_000;

class HttpError extends Error {
  constructor(status, message, options) {
    super(message, options);
    this.status = status;
  }
}

function hasControlCharacters(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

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
  const state = { token: undefined, tokenRefresh: undefined };
  return createHttpServer((request, response) => {
    void handleRequest(request, response, state).catch(() => {
      if (response.headersSent || response.writableEnded) {
        response.destroy();
        return;
      }
      response.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Bad request');
    });
  });
}

async function handleRequest(request, response, state) {
  const url = parseRequestTarget(request.url);

  if (url.pathname.startsWith('/fhir/R4/')) {
    await handleFhirProxy(request, response, state, url);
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

  let body;
  try {
    body = await readFile(filePath);
  } catch {
    response.writeHead(404);
    response.end('Not found');
    return;
  }
  response.writeHead(200, {
    'content-type': contentTypes[extname(filePath)] ?? 'application/octet-stream',
  });
  response.end(request.method === 'HEAD' ? undefined : body);
}

function parseRequestTarget(rawTarget) {
  const target = rawTarget ?? '/';
  if (
    typeof target !== 'string'
    || !target.startsWith('/')
    || target.startsWith('//')
    || target.includes('\\')
    || target.includes('#')
    || target.includes(' ')
    || hasControlCharacters(target)
  ) {
    throw new Error('Invalid request target');
  }

  const queryIndex = target.indexOf('?');
  const rawPath = queryIndex === -1 ? target : target.slice(0, queryIndex);
  let validationPath = rawPath;
  let depth = 0;
  while (true) {
    if (/%(?:2f|5c)/i.test(validationPath)) throw new Error('Invalid request target');
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(validationPath);
    } catch (error) {
      if (depth === 0) throw new Error('Invalid request target', { cause: error });
      break;
    }
    if (decodedPath.includes('\\') || hasControlCharacters(decodedPath)) {
      throw new Error('Invalid request target');
    }
    if (decodedPath.split(/[\\/]/).some((segment) => segment === '.' || segment === '..')) {
      throw new Error('Invalid request target');
    }
    if (decodedPath === validationPath) break;
    validationPath = decodedPath;
    depth += 1;
  }

  const url = new URL(target, 'http://localhost');
  if (url.origin !== 'http://localhost' || url.username || url.password || url.hash) {
    throw new Error('Invalid request target');
  }
  return url;
}

function medplumBaseUrl() {
  const baseUrl = process.env.MEDPLUM_BASE_URL ?? 'http://127.0.0.1:8103/';
  return baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
}

function fetchTimeoutSignal() {
  const configured = Number(process.env.MEDPLUM_FETCH_TIMEOUT_MS);
  const timeout = Number.isFinite(configured) && configured > 0
    ? Math.min(Math.floor(configured), 2_147_483_647)
    : DEFAULT_FETCH_TIMEOUT_MS;
  return AbortSignal.timeout(timeout);
}

async function readRequestBody(request) {
  const contentLength = Number(request.headers['content-length']);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    request.resume();
    throw new HttpError(413, 'Request body too large');
  }

  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of request) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        request.resume();
        throw new HttpError(413, 'Request body too large');
      }
      chunks.push(chunk);
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, 'Unable to read request body', { cause: error });
  }
  return Buffer.concat(chunks, size);
}

async function readLimitedBody(response) {
  const contentLength = Number(response.headers.get('content-length'));
  if (response.body && Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    await response.body.cancel().catch(() => {});
    throw new HttpError(502, 'Upstream response too large');
  }
  if (!response.body) return Buffer.alloc(0);

  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value);
      size += chunk.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        throw new HttpError(502, 'Upstream response too large');
      }
      chunks.push(chunk);
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new Error('Medplum upstream response stream failed', { cause: error });
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

async function getAccessToken(state) {
  if (state.token && state.token.expiresAt > Date.now()) return state.token.value;
  if (state.tokenRefresh) return state.tokenRefresh;

  const refresh = refreshAccessToken(state);
  state.tokenRefresh = refresh;
  try {
    return await refresh;
  } finally {
    if (state.tokenRefresh === refresh) state.tokenRefresh = undefined;
  }
}

async function refreshAccessToken(state) {
  const clientId = process.env.MEDPLUM_CLIENT_ID;
  const clientSecret = process.env.MEDPLUM_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('Medplum client credentials are not configured');

  const response = await fetch(new URL('oauth2/token', medplumBaseUrl()), {
    method: 'POST',
    redirect: 'error',
    signal: fetchTimeoutSignal(),
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`Medplum token request failed with ${response.status}`);
  }
  const body = await readLimitedBody(response);
  const tokens = JSON.parse(body.toString('utf8'));
  if (!tokens.access_token) throw new Error('Medplum token response did not include an access token');
  const expiresIn = Number(tokens.expires_in ?? 3600);
  state.token = {
    value: tokens.access_token,
    expiresAt: Date.now() + Math.max(expiresIn - 60, 0) * 1000,
  };
  return state.token.value;
}

async function handleFhirProxy(request, response, state, url) {
  try {
    const body = await readRequestBody(request);
    const token = await getAccessToken(state);
    const baseUrl = new URL(medplumBaseUrl());
    const target = new URL(`.${url.pathname}${url.search}`, baseUrl);
    if (target.origin !== baseUrl.origin) throw new Error('Invalid Medplum upstream origin');
    const headers = {
      accept: request.headers.accept ?? 'application/fhir+json',
      authorization: `Bearer ${token}`,
    };
    if (request.headers['content-type']) headers['content-type'] = request.headers['content-type'];

    const upstreamBody = request.method === 'GET' || request.method === 'HEAD' ? undefined : body;
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: upstreamBody,
      redirect: 'error',
      signal: fetchTimeoutSignal(),
    });
    const responseBody = await readLimitedBody(upstream);
    response.writeHead(upstream.status, {
      'content-type': upstream.headers.get('content-type') ?? 'application/fhir+json',
    });
    response.end(request.method === 'HEAD' ? undefined : responseBody);
  } catch (error) {
    if (response.headersSent || response.writableEnded) {
      response.destroy();
      return;
    }
    const status = error instanceof HttpError ? error.status : 502;
    const message = error instanceof HttpError ? error.message : 'Medplum upstream unavailable';
    response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ error: message }));
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 5173);
  createServer().listen(port, '127.0.0.1', () => {
    console.log(`Practice OS listening on http://127.0.0.1:${port}`);
  });
}
