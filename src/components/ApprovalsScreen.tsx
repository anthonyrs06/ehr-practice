import type { ApprovalItem } from './approvalsModel';

interface ApprovalsScreenProps {
  items: ApprovalItem[];
  isLoading?: boolean;
  error?: string | null;
  onApprove: (itemId: string) => void;
  onReject: (itemId: string) => void;
}

export function ApprovalsScreen({
  items,
  isLoading = false,
  error = null,
  onApprove,
  onReject,
}: ApprovalsScreenProps) {
  const pendingItems = items.filter((item) => item.status === 'pending');
  const history = items.flatMap((item) =>
    item.history.map((entry) => ({ item, entry })),
  );

  return (
    <section className="approvals-screen" aria-labelledby="approvals-heading">
      <h2 id="approvals-heading">Approvals</h2>
      <p>
        <strong>Local demonstration only.</strong> Approve or reject updates this
        screen only; it does not sign notes, send documents, or persist data.
      </p>
      {isLoading ? (
        <p role="status">Loading approvals…</p>
      ) : error ? (
        <p role="alert">
          <strong>Unable to load approvals.</strong> {error}
        </p>
      ) : (
        <>
          <p>Synthetic data only. {pendingItems.length} pending approval(s).</p>

          {pendingItems.length === 0 ? (
            <div className="approval-empty">
              <h3>No pending approvals</h3>
              <p>You are all caught up.</p>
            </div>
          ) : (
            <div className="approval-list">
              {pendingItems.map((item) => (
                <article className="approval-card" key={item.id}>
                  <p className="approval-kind">{item.kind}</p>
                  <h3>{item.title}</h3>
                  <p>
                    {item.patientName} · {item.clinicianName}
                  </p>
                  <p>{item.content}</p>
                  <div className="approval-actions">
                    <button type="button" onClick={() => onApprove(item.id)}>
                      Approve
                    </button>
                    <button type="button" onClick={() => onReject(item.id)}>
                      Reject
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <section aria-labelledby="approval-history-heading">
            <h3 id="approval-history-heading">Status history</h3>
            <ol className="approval-audit">
              {history.map(({ item, entry }) => (
                <li key={entry.id}>
                  <strong>{item.title}</strong>: {entry.status} by {entry.actor}{' '}
                  <time dateTime={entry.at}>{entry.at}</time>
                  <p>{entry.note}</p>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </section>
  );
}
