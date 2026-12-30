// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { App } from '../src/App';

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
  vi.unstubAllGlobals();
});

async function clickButton(button: HTMLButtonElement) {
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

function buttonWithText(text: string): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === text,
  );
  if (!button) throw new Error(`Missing button: ${text}`);
  return button;
}

function approvalCard(title: string): HTMLElement {
  const card = Array.from(container.querySelectorAll('.approval-card')).find(
    (candidate) => candidate.querySelector('h3')?.textContent === title,
  );
  if (!card) throw new Error(`Missing approval card: ${title}`);
  return card as HTMLElement;
}

test('app routes local approve and reject actions through audit history', async () => {
  await act(async () => {
    root.render(createElement(App));
  });
  await clickButton(buttonWithText('Approvals'));

  expect(container.textContent).toContain('Unsigned follow-up note');
  expect(container.textContent).toContain('2 pending approval(s)');

  const approve = Array.from(
    approvalCard('Unsigned follow-up note').querySelectorAll('button'),
  ).find((button) => button.textContent === 'Approve');
  if (!approve) throw new Error('Missing Approve button');
  await clickButton(approve);

  expect(container.textContent).toContain('1 pending approval(s)');
  expect(container.textContent).toContain('Approved locally; no chart action was taken.');

  const reject = Array.from(
    approvalCard('Intake document flag').querySelectorAll('button'),
  ).find((button) => button.textContent === 'Reject');
  if (!reject) throw new Error('Missing Reject button');
  await clickButton(reject);

  expect(container.textContent).toContain('No pending approvals');
  expect(container.textContent).toContain('Rejected locally; no document action was taken.');
});

test('a loopback draft is added to approvals as an unsigned local item', async () => {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ response: 'S: Draft created by the app integration test' }),
  });
  vi.stubGlobal('fetch', fetchMock);

  await act(async () => {
    root.render(createElement(App));
  });
  const blakeButton = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent?.includes('Blake Sample'),
  );
  if (!blakeButton) throw new Error('Missing synthetic patient: Blake Sample');
  await clickButton(blakeButton as HTMLButtonElement);
  await clickButton(buttonWithText('Note drafter'));

  const form = container.querySelector('.note-drafter form');
  if (!form) throw new Error('Missing note drafter form');
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });

  expect(fetchMock).toHaveBeenCalledOnce();
  expect(container.textContent).toContain('Local demonstration only');
  expect(container.textContent).toContain('AI-drafted follow-up note');
  expect(approvalCard('AI-drafted follow-up note').textContent).toContain('Blake Sample');
  expect(container.textContent).toContain('S: Draft created by the app integration test');
  expect(container.textContent).toContain('3 pending approval(s)');
});
