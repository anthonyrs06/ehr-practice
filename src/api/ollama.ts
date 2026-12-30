export const OLLAMA_ORIGIN = 'http://127.0.0.1:11434';

export interface OllamaDraftConfig {
  model?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface OllamaDraftDependencies {
  fetch?: typeof fetch;
}

export async function draftNoteWithOllama(
  transcript: string,
  config: OllamaDraftConfig = {},
  dependencies: OllamaDraftDependencies = {},
): Promise<string> {
  const model = (config.model ?? 'mistral-5-nano:latest').trim();
  const timeoutMs = config.timeoutMs ?? 30_000;
  if (!transcript.trim()) {
    throw new Error('Synthetic transcript is required.');
  }
  if (!model) {
    throw new Error('Ollama model is required.');
  }
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new Error('Timeout must be greater than 0 ms.');
  }
  const fetchImpl = dependencies.fetch ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(`${OLLAMA_ORIGIN}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt: `Draft a behavioral-health note from this synthetic session transcript:\n${transcript}`,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Ollama request failed (${response.status}).`);
    }
    const payload: unknown = await response.json();
    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('response' in payload) ||
      typeof payload.response !== 'string' ||
      !payload.response.trim()
    ) {
      throw new Error('Ollama returned an invalid draft response.');
    }
    return payload.response;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(`Ollama request timed out after ${timeoutMs} ms.`, { cause: error });
    }
    if (
      error instanceof Error &&
      (error.message.startsWith('Ollama request failed') ||
        error.message.startsWith('Ollama returned'))
    ) {
      throw error;
    }
    throw new Error(`Could not reach local Ollama at ${OLLAMA_ORIGIN}.`, { cause: error });
  } finally {
    clearTimeout(timeout);
  }
}
