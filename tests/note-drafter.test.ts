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
        initialTranscript: 'Synthetic session transcript',
        draftNote,
        onDraft,
      }),
    );
  });

  expect(container.textContent).toContain('No draft yet');
  expect(container.textContent).toContain('http://127.0.0.1:11434');
  await submitDrafter();

  expect(draftNote).toHaveBeenCalledWith('Synthetic session transcript', {
    model: 'mistral-5-nano:latest',
    timeoutMs: 30_000,
  });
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
        initialTranscript: 'Synthetic session transcript',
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
        initialTranscript: 'Synthetic session transcript',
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
