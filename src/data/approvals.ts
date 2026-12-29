import type { ApprovalItem } from '../components/approvalsModel';

export const syntheticApprovals: ApprovalItem[] = [
  {
    id: 'approval-note-follow-up',
    kind: 'note',
    title: 'Unsigned follow-up note',
    patientName: 'Avery Example',
    clinicianName: 'Dr. Jordan Synthetic',
    content: 'S: Synthetic patient reports improved sleep.\nA: Follow-up assessment draft.\nP: Continue synthetic care plan.',
    status: 'pending',
    createdAt: '2026-12-29T11:30:00.000Z',
    history: [
      {
        id: 'approval-note-follow-up-status-1',
        status: 'pending',
        at: '2026-12-29T11:30:00.000Z',
        actor: 'Local note drafter',
        note: 'Routed for clinician review.',
      },
    ],
  },
  {
    id: 'approval-document-intake',
    kind: 'document',
    title: 'Intake document flag',
    patientName: 'Blake Sample',
    clinicianName: 'Dr. Morgan Sample',
    content: 'Synthetic intake document requires clinician review before any local demo action.',
    status: 'pending',
    createdAt: '2026-12-29T11:45:00.000Z',
    history: [
      {
        id: 'approval-document-intake-status-1',
        status: 'pending',
        at: '2026-12-29T11:45:00.000Z',
        actor: 'Synthetic intake agent',
        note: 'Routed for clinician review.',
      },
    ],
  },
  {
    id: 'approval-note-initial',
    kind: 'note',
    title: 'Initial assessment note',
    patientName: 'Casey Demo',
    clinicianName: 'Dr. Riley Demo',
    content: 'Synthetic initial assessment note.',
    status: 'approved',
    createdAt: '2026-12-29T10:00:00.000Z',
    history: [
      {
        id: 'approval-note-initial-status-1',
        status: 'pending',
        at: '2026-12-29T10:00:00.000Z',
        actor: 'Local note drafter',
        note: 'Routed for clinician review.',
      },
      {
        id: 'approval-note-initial-status-2',
        status: 'approved',
        at: '2026-12-29T10:10:00.000Z',
        actor: 'Dr. Riley Demo',
        note: 'Approved locally; no chart action was taken.',
      },
    ],
  },
];
