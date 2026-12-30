import { expect, test } from 'vitest';
import { AgentContractError } from '../src/agents/contracts';
import { LocalAgentEventBridge } from '../src/agents/eventBridge';

const encounterCompleted = {
  id: 'event-encounter-1',
  type: 'encounter.completed',
  occurredAt: '2026-12-29T12:00:00.000Z',
  patientId: 'patient-synthetic-1',
  encounterId: 'encounter-synthetic-1',
  clinicianId: 'practitioner-synthetic-1',
} as const;

test('encounter completion routes to note, coding, and follow-up commands', () => {
  const bridge = new LocalAgentEventBridge();

  const result = bridge.dispatch(encounterCompleted);

  expect(result.status).toBe('routed');
  expect(result.duplicate).toBe(false);
  expect(result.commands.map((command) => command.type)).toEqual([
    'draft-note',
    'suggest-coding',
    'create-follow-up',
  ]);
  expect(result.commands.every((command) => command.eventId === encounterCompleted.id)).toBe(true);
  expect(result.commands.every((command) => command.requiresApproval)).toBe(true);
});

test('dispatching the same event id is idempotent', () => {
  const bridge = new LocalAgentEventBridge();
  const first = bridge.dispatch(encounterCompleted);

  const second = bridge.dispatch(encounterCompleted);

  expect(second).toEqual({ ...first, duplicate: true });
  expect(second.commands).toEqual(first.commands);
});

test('reusing an event id with different content is rejected', () => {
  const bridge = new LocalAgentEventBridge();
  bridge.dispatch(encounterCompleted);

  expect(() => bridge.dispatch({ ...encounterCompleted, patientId: 'patient-other' }))
    .toThrowError(/different content/);
});

test.each([
  ['not an object', null],
  ['an unknown event type', { ...encounterCompleted, type: 'encounter.updated' }],
  ['a missing required field', { ...encounterCompleted, encounterId: undefined }],
  ['an invalid timestamp', { ...encounterCompleted, occurredAt: 'not-a-date' }],
  ['an empty event id', { ...encounterCompleted, id: '' }],
])('dispatch rejects %s', (_label, input) => {
  const bridge = new LocalAgentEventBridge();

  expect(() => bridge.dispatch(input)).toThrowError(AgentContractError);
});

test('agent output remains pending until the clinician approves its Task', () => {
  const bridge = new LocalAgentEventBridge({
    now: () => new Date('2026-12-29T12:05:00.000Z'),
  });
  const command = bridge.dispatch(encounterCompleted).commands
    .find((item) => item.type === 'draft-note');
  if (!command) throw new Error('Expected a draft-note command');

  const pending = bridge.receiveResult({
    commandId: command.id,
    output: { type: 'draft-note', template: 'SOAP', content: 'Synthetic draft note' },
  });

  expect(pending.status).toBe('approval_required');
  if (pending.status !== 'approval_required') throw new Error('Expected approval to be required');
  expect(pending.task).toMatchObject({
    resourceType: 'Task',
    id: `${encounterCompleted.id}.draft-note.approval`,
    status: 'requested',
    intent: 'order',
    for: { reference: `Patient/${encounterCompleted.patientId}` },
    focus: { reference: `Encounter/${encounterCompleted.encounterId}` },
    owner: { reference: `Practitioner/${encounterCompleted.clinicianId}` },
    authoredOn: '2026-12-29T12:05:00.000Z',
  });
  expect(bridge.getCommandResult(command.id)).toEqual(pending);
  expect(bridge.listApprovalTasks()).toEqual([pending.task]);

  const approved = bridge.approveTask(pending.task.id, encounterCompleted.clinicianId);

  expect(approved).toMatchObject({
    status: 'completed',
    commandId: command.id,
    decidedBy: encounterCompleted.clinicianId,
    decidedAt: '2026-12-29T12:05:00.000Z',
  });
  if (approved.status !== 'completed') throw new Error('Expected the command to be completed');
  expect(approved.task.status).toBe('completed');
  expect(bridge.listApprovalTasks()[0].status).toBe('completed');
});

test('clinician rejection is explicit and prevents later approval', () => {
  const bridge = new LocalAgentEventBridge({
    now: () => new Date('2026-12-29T12:10:00.000Z'),
  });
  const command = bridge.dispatch(encounterCompleted).commands[0];
  const pending = bridge.receiveResult({
    commandId: command.id,
    output: { type: 'draft-note', template: 'SOAP', content: 'Synthetic draft note' },
  });
  if (pending.status !== 'approval_required') throw new Error('Expected approval to be required');

  const rejected = bridge.rejectTask(
    pending.task.id,
    encounterCompleted.clinicianId,
    'Synthetic clinician rejection',
  );

  expect(rejected).toMatchObject({
    status: 'rejected',
    commandId: command.id,
    reason: 'Synthetic clinician rejection',
    decidedBy: encounterCompleted.clinicianId,
    decidedAt: '2026-12-29T12:10:00.000Z',
  });
  if (rejected.status !== 'rejected') throw new Error('Expected the command to be rejected');
  expect(rejected.task.status).toBe('rejected');
  expect(bridge.getCommandResult(command.id)).toEqual(rejected);
  expect(() => bridge.approveTask(pending.task.id, encounterCompleted.clinicianId))
    .toThrowError(AgentContractError);
});

test('cancelling a command cancels its pending approval Task', () => {
  const bridge = new LocalAgentEventBridge({
    now: () => new Date('2026-12-29T12:15:00.000Z'),
  });
  const command = bridge.dispatch(encounterCompleted).commands[0];
  const pending = bridge.receiveResult({
    commandId: command.id,
    output: { type: 'draft-note', template: 'SOAP', content: 'Synthetic draft note' },
  });
  if (pending.status !== 'approval_required') throw new Error('Expected approval to be required');

  const cancelled = bridge.cancelCommand(command.id, 'Synthetic cancellation');

  expect(cancelled).toMatchObject({
    status: 'cancelled',
    commandId: command.id,
    reason: 'Synthetic cancellation',
    cancelledAt: '2026-12-29T12:15:00.000Z',
  });
  if (cancelled.status !== 'cancelled') throw new Error('Expected the command to be cancelled');
  expect(cancelled.task?.status).toBe('cancelled');
  expect(bridge.listApprovalTasks()[0].status).toBe('cancelled');
  expect(() => bridge.approveTask(pending.task.id, encounterCompleted.clinicianId))
    .toThrowError(AgentContractError);
});

test('a cancelled command rejects late agent output', () => {
  const bridge = new LocalAgentEventBridge({
    now: () => new Date('2026-12-29T12:20:00.000Z'),
  });
  const command = bridge.dispatch(encounterCompleted).commands[0];

  const cancelled = bridge.cancelCommand(command.id, 'Synthetic cancellation before output');

  expect(cancelled).toMatchObject({ status: 'cancelled', commandId: command.id });
  expect(cancelled.task).toBeUndefined();
  expect(bridge.listApprovalTasks()).toHaveLength(0);
  expect(() => bridge.receiveResult({
    commandId: command.id,
    output: { type: 'draft-note', template: 'SOAP', content: 'Late synthetic output' },
  })).toThrowError(AgentContractError);
  expect(bridge.getCommandResult(command.id)).toEqual(cancelled);
});

test('coding suggestions and follow-up requests also require approval', () => {
  const bridge = new LocalAgentEventBridge();
  const commands = bridge.dispatch(encounterCompleted).commands;
  const codingCommand = commands.find((command) => command.type === 'suggest-coding');
  const followUpCommand = commands.find((command) => command.type === 'create-follow-up');
  if (!codingCommand || !followUpCommand) throw new Error('Expected coding and follow-up commands');

  const coding = bridge.receiveResult({
    commandId: codingCommand.id,
    output: {
      type: 'coding-suggestions',
      suggestions: [{ code: 'SYNTHETIC-CODE', display: 'Synthetic finding', confidence: 0.9 }],
    },
  });
  const followUp = bridge.receiveResult({
    commandId: followUpCommand.id,
    output: {
      type: 'follow-up',
      title: 'Synthetic follow-up',
      description: 'Synthetic care coordination request',
      dueOn: '2027-01-15',
    },
  });

  expect(coding.status).toBe('approval_required');
  expect(followUp.status).toBe('approval_required');
  expect(bridge.listApprovalTasks().map((task) => task.id)).toEqual([
    `${codingCommand.id}.approval`,
    `${followUpCommand.id}.approval`,
  ]);
});
