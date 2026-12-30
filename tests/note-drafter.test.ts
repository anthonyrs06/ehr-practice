// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NoteDrafter } from '../src/components/NoteDrafter';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function submitDrafter() {
  const form = container.querySelector('form');
  if (!form) throw new Error('Missing note drafter form');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

test('drafts locally and routes the unsigned result to approvals', async () => {
  const draftNote = vi.fn().mockResolvedValue('S: Local synthetic draft');
  const onDraft = vi.fn();
  await act(async () => {
    root.render(
      createElement(NoteDrafter, {
        draftNote,
        onDraft,
      }),
    );
  });

  expect(container.textContent).toContain('No draft yet');
  expect(container.textContent).toContain('http://127.0.0.1:11434');
  const transcript = container.querySelector('textarea');
  expect(transcript?.readOnly).toBe(true);
  expect(transcript?.value).toBe(
    'Clinician: Synthetic patient reports improved sleep and no new symptoms.\nPatient: Synthetic patient confirms the care plan is clear.',
  );
  await submitDrafter();

  expect(draftNote).toHaveBeenCalledWith(
    'Clinician: Synthetic patient reports improved sleep and no new symptoms.\nPatient: Synthetic patient confirms the care plan is clear.',
    {
      model: 'mistral-5-nano:latest',
      timeoutMs: 30_000,
      signal: expect.any(AbortSignal),
    },
  );
  expect(onDraft).toHaveBeenCalledWith('S: Local synthetic draft');
  expect(container.textContent).toContain('S: Local synthetic draft');
  expect(container.textContent).toContain('routed to Approvals as unsigned');
});

test('shows a local draft error without routing an empty result', async () => {
  const draftNote = vi.fn().mockRejectedValue(new Error('Local Ollama is unavailable'));
  const onDraft = vi.fn();
  await act(async () => {
    root.render(
      createElement(NoteDrafter, {
        draftNote,
        onDraft,
      }),
    );
  });

  await submitDrafter();

  const alert = container.querySelector('[role="alert"]');
  expect(alert?.textContent).toContain('Local Ollama is unavailable');
  expect(onDraft).not.toHaveBeenCalled();
  expect(container.textContent).toContain('No draft yet');
});

test('shows a loading state while local Ollama is drafting', async () => {
  let resolveDraft!: (content: string) => void;
  const draftNote = vi.fn(
    () =>
      new Promise<string>((resolve) => {
        resolveDraft = resolve;
      }),
  );
  await act(async () => {
    root.render(
      createElement(NoteDrafter, {
        draftNote,
        onDraft: () => {},
      }),
    );
  });

  await submitDrafter();

  const button = container.querySelector('button[type="submit"]');
  expect(button?.hasAttribute('disabled')).toBe(true);
  expect(container.querySelector('[role="status"]')?.textContent).toContain(
    'Drafting with local Ollama',
  );

  await act(async () => {
    resolveDraft('S: Finished local draft');
    await Promise.resolve();
  });
  expect(button?.hasAttribute('disabled')).toBe(false);
});

test('aborts and ignores a completion after the drafter unmounts', async () => {
  let resolveDraft!: (content: string) => void;
  const draftNote = vi.fn(
    (_transcript: string, _config: { signal?: AbortSignal }) => {
      void _transcript;
      void _config;
      return new Promise<string>((resolve) => {
        resolveDraft = resolve;
      });
    },
  );
  const onDraft = vi.fn();
  await act(async () => {
    root.render(createElement(NoteDrafter, { draftNote, onDraft }));
  });
  await submitDrafter();
  const signal = draftNote.mock.calls[0][1].signal;

  await act(async () => {
    root.render(createElement('div'));
  });
  await act(async () => {
    resolveDraft('S: Stale completion');
    await Promise.resolve();
  });

  expect(signal?.aborted).toBe(true);
  expect(onDraft).not.toHaveBeenCalled();
});

test('prevents overlapping submissions from starting multiple requests', async () => {
  const draftNote = vi.fn(() => new Promise<string>(() => {}));
  await act(async () => {
    root.render(createElement(NoteDrafter, { draftNote, onDraft: () => {} }));
  });
  const form = container.querySelector('form');
  if (!form) throw new Error('Missing note drafter form');

  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });

  expect(draftNote).toHaveBeenCalledOnce();
});
