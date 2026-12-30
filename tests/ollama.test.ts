import { expect, test, vi } from 'vitest';
import { draftNoteWithOllama, OLLAMA_ORIGIN } from '../src/api/ollama';

test('drafts from the loopback Ollama generate endpoint with the configured model', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ response: 'S: Synthetic session summary\n', done: true }),
  });

  const draft = await draftNoteWithOllama(
    'Synthetic patient reports improved sleep.',
    { model: 'local-test-model', timeoutMs: 1_000 },
    { fetch: fetchMock },
  );

  expect(draft).toBe('S: Synthetic session summary\n');
  expect(fetchMock).toHaveBeenCalledOnce();
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe(`${OLLAMA_ORIGIN}/api/generate`);
  expect(OLLAMA_ORIGIN).toBe('http://127.0.0.1:11434');
  expect(init.method).toBe('POST');
  expect(JSON.parse(init.body)).toMatchObject({
    model: 'local-test-model',
    stream: false,
  });
  expect(JSON.parse(init.body).prompt).toContain('Synthetic patient reports improved sleep.');
});

test('reports an HTTP failure from local Ollama', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: false,
    status: 503,
    json: async () => ({}),
  });

  await expect(
    draftNoteWithOllama('Synthetic transcript', {}, { fetch: fetchMock }),
  ).rejects.toThrow('Ollama request failed (503).');
});

test('aborts a stalled request after the configured timeout', async () => {
  vi.useFakeTimers();
  try {
    const fetchMock = vi.fn((_url: string, init: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    const pendingDraft = draftNoteWithOllama(
      'Synthetic transcript',
      { timeoutMs: 25 },
      { fetch: fetchMock as unknown as typeof fetch },
    );
    const outcome = pendingDraft.then(
      () => ({ status: 'fulfilled' as const }),
      (error: unknown) => ({ status: 'rejected' as const, error }),
    );
    await vi.advanceTimersByTimeAsync(25);
    const result = await outcome;
    if (result.status === 'fulfilled') {
      throw new Error('Expected the request to time out.');
    }
    expect(result.error).toBeInstanceOf(Error);
    expect((result.error as Error).message).toBe(
      'Ollama request timed out after 25 ms.',
    );
  } finally {
    vi.useRealTimers();
  }
});

test.each([
  { transcript: '  ', config: {}, message: 'Synthetic transcript is required.' },
  { transcript: 'Synthetic', config: { model: ' ' }, message: 'Ollama model is required.' },
  { transcript: 'Synthetic', config: { timeoutMs: 0 }, message: 'Timeout must be greater than 0 ms.' },
])('validates draft input: $message', async ({ transcript, config, message }) => {
  const fetchMock = vi.fn();

  await expect(
    draftNoteWithOllama(transcript, config, { fetch: fetchMock }),
  ).rejects.toThrow(message);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('rejects a malformed Ollama response instead of returning an empty draft', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ done: true }),
  });

  await expect(
    draftNoteWithOllama('Synthetic transcript', {}, { fetch: fetchMock }),
  ).rejects.toThrow('Ollama returned an invalid draft response.');
});

test('explains when the loopback Ollama instance cannot be reached', async () => {
  const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'));

  await expect(
    draftNoteWithOllama('Synthetic transcript', {}, { fetch: fetchMock }),
  ).rejects.toThrow('Could not reach local Ollama at http://127.0.0.1:11434.');
});
