export type AuditSubjectType = 'chart' | 'claim' | 'note';
export type AuditMetadataValue =
  | string
  | number
  | boolean
  | null
  | readonly AuditMetadataValue[]
  | { readonly [key: string]: AuditMetadataValue };
export type AuditMetadata = Readonly<Record<string, AuditMetadataValue>>;

export interface AuditEvent {
  readonly id: string;
  readonly occurredAt: string;
  readonly actorId: string;
  readonly action: string;
  readonly subjectType: AuditSubjectType;
  readonly subjectId: string;
  readonly summary: string;
  readonly metadata?: AuditMetadata;
}

export type AuditEventInput = Omit<AuditEvent, 'metadata'> & {
  readonly metadata?: AuditMetadata;
};

function snapshotMetadata(value: AuditMetadataValue): AuditMetadataValue {
  if (Array.isArray(value)) {
    return Object.freeze(value.map((item) => snapshotMetadata(item)));
  }
  if (value !== null && typeof value === 'object') {
    return Object.freeze(Object.fromEntries(
      Object.entries(value).map(([key, child]) => [key, snapshotMetadata(child)]),
    ));
  }
  return value;
}

/** Append an event without mutating the existing local log. */
export function appendAuditEvent(
  events: readonly AuditEvent[],
  input: AuditEventInput,
): readonly AuditEvent[] {
  if (events.some((event) => event.id === input.id)) {
    throw new Error(`Duplicate audit event id: ${input.id}`);
  }

  const event = Object.freeze({
    ...input,
    ...(input.metadata === undefined ? {} : { metadata: snapshotMetadata(input.metadata) as AuditMetadata }),
  });
  const ordered = [...events, event].sort((left, right) => {
    const timeDifference = Date.parse(left.occurredAt) - Date.parse(right.occurredAt);
    return timeDifference || left.id.localeCompare(right.id);
  });
  return Object.freeze(ordered);
}
