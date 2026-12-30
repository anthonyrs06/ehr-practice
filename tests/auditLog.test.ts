import { expect, test } from 'vitest';
import { appendAuditEvent } from '../src/agents/auditLog';

function event(id: string, occurredAt: string) {
  return {
    id,
    occurredAt,
    actorId: 'agent-synthetic',
    action: 'claim.scrubbed',
    subjectType: 'claim' as const,
    subjectId: 'claim-synthetic-1',
    summary: 'Synthetic claim scrubbed locally',
  };
}

test('audit events are returned in chronological order', () => {
  let events = appendAuditEvent([], event('event-later', '2026-12-29T12:02:00.000Z'));
  events = appendAuditEvent(events, event('event-earlier', '2026-12-29T12:01:00.000Z'));

  expect(events.map((item) => item.id)).toEqual(['event-earlier', 'event-later']);
});

test('audit events are immutable snapshots of their input', () => {
  const metadata = { details: { synthetic: true }, tags: ['local'] };
  const events = appendAuditEvent([], {
    ...event('event-immutable', '2026-12-29T12:03:00.000Z'),
    metadata,
  });

  metadata.details.synthetic = false;
  metadata.tags.push('changed');

  expect(events[0].metadata).toEqual({ details: { synthetic: true }, tags: ['local'] });
  expect(Object.isFrozen(events)).toBe(true);
  expect(Object.isFrozen(events[0])).toBe(true);
  expect(Object.isFrozen(events[0].metadata)).toBe(true);
  expect(Object.isFrozen(events[0].metadata?.details)).toBe(true);
  expect(Object.isFrozen(events[0].metadata?.tags)).toBe(true);
});

test('audit event ids are unique within a local log', () => {
  const events = appendAuditEvent([], event('event-duplicate', '2026-12-29T12:04:00.000Z'));

  expect(() => appendAuditEvent(events, event('event-duplicate', '2026-12-29T12:05:00.000Z')))
    .toThrow('Duplicate audit event id: event-duplicate');
});
