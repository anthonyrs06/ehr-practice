// @vitest-environment jsdom

import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { ClaimsReview } from '../src/components/ClaimsReview';
import { createClaimDraft } from '../src/billing/draftClaims';
import { syntheticEncounter } from '../src/data/billingSynthetic';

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

function approveButton(): HTMLButtonElement {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === 'Approve claim',
  );
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error('Missing approve claim button');
  }
  return button;
}

test('requires an explicit clinician approval callback', async () => {
  const claim = createClaimDraft(syntheticEncounter);
  await act(async () =>
    root.render(createElement(ClaimsReview, { claims: [claim] })),
  );

  expect(approveButton().disabled).toBe(true);
  expect(container.querySelector('[role="status"]')?.textContent).toBe(
    'No billing submitted.',
  );

  await act(async () => {
    approveButton().dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  expect(container.querySelector('[role="status"]')?.textContent).toBe(
    'No billing submitted.',
  );
});
