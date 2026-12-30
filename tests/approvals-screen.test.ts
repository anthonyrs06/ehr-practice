import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ApprovalsScreen } from '../src/components/ApprovalsScreen';
import { syntheticApprovals } from '../src/data/approvals';

test('approvals screen renders synthetic pending items and audit history', () => {
  const html = renderToString(
    createElement(ApprovalsScreen, {
      items: syntheticApprovals,
      onApprove: () => {},
      onReject: () => {},
    }),
  );

  expect(html).toContain('Approvals');
  expect(html).toContain('Local demonstration only');
  expect(html).toContain('Unsigned follow-up note');
  expect(html).toContain('Intake document flag');
  expect(html).toContain('Approve');
  expect(html).toContain('Reject');
  expect(html).toContain('Status history');
  expect(html).toContain('Routed for clinician review.');
  expect(html).toContain('Synthetic data only');
});

test('approvals screen shows a loading state', () => {
  const html = renderToString(
    createElement(ApprovalsScreen, {
      items: syntheticApprovals,
      isLoading: true,
      onApprove: () => {},
      onReject: () => {},
    }),
  );

  expect(html).toContain('Loading approvals');
  expect(html).not.toContain('Unsigned follow-up note');
});

test('approvals screen shows an empty state when nothing is pending', () => {
  const html = renderToString(
    createElement(ApprovalsScreen, {
      items: [],
      onApprove: () => {},
      onReject: () => {},
    }),
  );

  expect(html).toContain('No pending approvals');
  expect(html).toContain('You are all caught up');
});

test('approvals screen shows a load error', () => {
  const html = renderToString(
    createElement(ApprovalsScreen, {
      items: syntheticApprovals,
      error: 'Synthetic approval service unavailable',
      onApprove: () => {},
      onReject: () => {},
    }),
  );

  expect(html).toContain('Unable to load approvals');
  expect(html).toContain('Synthetic approval service unavailable');
  expect(html).not.toContain('Unsigned follow-up note');
});
