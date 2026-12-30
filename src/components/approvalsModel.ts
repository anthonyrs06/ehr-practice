export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ApprovalDecision = Exclude<ApprovalStatus, 'pending'>;

export interface ApprovalHistoryEntry {
  id: string;
  status: ApprovalStatus;
  at: string;
  actor: string;
  note: string;
}

export interface ApprovalItem {
  id: string;
  kind: 'note' | 'document';
  title: string;
  patientName: string;
  clinicianName: string;
  content: string;
  status: ApprovalStatus;
  createdAt: string;
  history: ApprovalHistoryEntry[];
}

export function createDraftApproval(
  id: string,
  content: string,
  createdAt: string,
  patientName: string,
): ApprovalItem {
  return {
    id,
    kind: 'note',
    title: 'AI-drafted follow-up note',
    patientName,
    clinicianName: 'Dr. Jordan Synthetic',
    content,
    status: 'pending',
    createdAt,
    history: [
      {
        id: `${id}-status-1`,
        status: 'pending',
        at: createdAt,
        actor: 'Local note drafter',
        note: 'Routed for clinician review.',
      },
    ],
  };
}

export function resolveApproval(
  item: ApprovalItem,
  decision: ApprovalDecision,
  at: string,
  actor: string,
): ApprovalItem {
  if (item.status !== 'pending') {
    return item;
  }

  return {
    ...item,
    status: decision,
    history: [
      ...item.history,
      {
        id: `${item.id}-status-${item.history.length + 1}`,
        status: decision,
        at,
        actor,
        note:
          decision === 'approved'
            ? 'Approved locally; no chart action was taken.'
            : 'Rejected locally; no document action was taken.',
      },
    ],
  };
}
