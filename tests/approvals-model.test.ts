import { expect, test } from 'vitest';
import {
  resolveApproval,
  type ApprovalItem,
} from '../src/components/approvalsModel';

const pendingItem: ApprovalItem = {
  id: 'approval-note-1',
  kind: 'note',
  title: 'Unsigned follow-up note',
  patientName: 'Avery Example',
  clinicianName: 'Dr. Jordan Synthetic',
  content: 'S: Synthetic follow-up summary',
  status: 'pending',
  createdAt: '2026-12-29T12:00:00.000Z',
  history: [
    {
      id: 'approval-note-1-status-1',
      status: 'pending',
      at: '2026-12-29T12:00:00.000Z',
      actor: 'Local note drafter',
      note: 'Routed for clinician review.',
    },
  ],
};

test('approve records an audit entry without changing the original item', () => {
  const approved = resolveApproval(
    pendingItem,
    'approved',
    '2026-12-29T12:05:00.000Z',
    'Dr. Jordan Synthetic',
  );

  expect(approved.status).toBe('approved');
  expect(approved.content).toBe(pendingItem.content);
  expect(approved.history).toHaveLength(2);
  expect(approved.history[1]).toEqual({
    id: 'approval-note-1-status-2',
    status: 'approved',
    at: '2026-12-29T12:05:00.000Z',
    actor: 'Dr. Jordan Synthetic',
    note: 'Approved locally; no chart action was taken.',
  });
  expect(pendingItem.status).toBe('pending');
  expect(pendingItem.history).toHaveLength(1);
});
