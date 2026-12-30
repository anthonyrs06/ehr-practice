export interface EncounterCompletedEvent {
  id: string;
  type: 'encounter.completed';
  occurredAt: string;
  patientId: string;
  encounterId: string;
  clinicianId: string;
}

export type AgentEvent = EncounterCompletedEvent;

interface AgentCommandBase {
  id: string;
  eventId: string;
  patientId: string;
  encounterId: string;
  clinicianId: string;
  requiresApproval: true;
}

export type AgentCommand =
  | (AgentCommandBase & { type: 'draft-note' })
  | (AgentCommandBase & { type: 'suggest-coding' })
  | (AgentCommandBase & { type: 'create-follow-up' });

export type AgentCommandType = AgentCommand['type'];

export interface DraftNoteOutput {
  type: 'draft-note';
  template: 'SOAP' | 'DAP';
  content: string;
}

export interface CodeSuggestion {
  code: string;
  display: string;
  confidence?: number;
}

export type AgentOutput =
  | DraftNoteOutput
  | { type: 'coding-suggestions'; suggestions: CodeSuggestion[] }
  | { type: 'follow-up'; title: string; description: string; dueOn?: string };

export interface AgentResult {
  commandId: string;
  output: AgentOutput;
}

export interface FhirReference {
  reference: string;
}

export interface AgentApprovalTask {
  resourceType: 'Task';
  id: string;
  identifier: Array<{ system: string; value: string }>;
  status: 'requested' | 'completed' | 'rejected' | 'cancelled';
  intent: 'order';
  code: { text: string };
  description: string;
  for: FhirReference;
  focus: FhirReference;
  owner: FhirReference;
  authoredOn: string;
  lastModified: string;
  input: Array<{ type: { text: string }; valueString: string }>;
  note: Array<{ text: string; authorString?: string; time?: string }>;
}

interface AgentCommandReference {
  commandId: string;
  eventId: string;
}

export type AgentCommandResult =
  | (AgentCommandReference & {
      status: 'approval_required';
      output: AgentOutput;
      task: AgentApprovalTask;
    })
  | (AgentCommandReference & {
      status: 'completed';
      output: AgentOutput;
      task: AgentApprovalTask;
      decidedBy: string;
      decidedAt: string;
    })
  | (AgentCommandReference & {
      status: 'rejected';
      output: AgentOutput;
      task: AgentApprovalTask;
      reason: string;
      decidedBy: string;
      decidedAt: string;
    })
  | (AgentCommandReference & {
      status: 'cancelled';
      reason: string;
      cancelledAt: string;
      output?: AgentOutput;
      task?: AgentApprovalTask;
    });

export interface AgentDispatchResult {
  status: 'routed';
  commands: AgentCommand[];
  duplicate: boolean;
}

export interface LocalAgentEventBridgeOptions {
  now?: () => Date;
}

export type AgentErrorCode =
  | 'MALFORMED_EVENT'
  | 'EVENT_CONFLICT'
  | 'MALFORMED_RESULT'
  | 'UNKNOWN_COMMAND'
  | 'UNKNOWN_TASK'
  | 'COMMAND_OUTPUT_MISMATCH'
  | 'RESULT_CONFLICT'
  | 'APPROVAL_ALREADY_RESOLVED'
  | 'INVALID_DECISION'
  | 'COMMAND_CANCELLED';

export class AgentContractError extends Error {
  constructor(
    public readonly code: AgentErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AgentContractError';
  }
}

function malformedEvent(message: string): never {
  throw new AgentContractError('MALFORMED_EVENT', `Malformed agent event: ${message}`);
}

function requiredString(record: Record<string, unknown>, field: string): string {
  const value = record[field];
  if (typeof value !== 'string' || value.trim() === '') {
    return malformedEvent(`${field} must be a non-empty string`);
  }
  return value;
}

export function parseAgentEvent(input: unknown): AgentEvent {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return malformedEvent('expected an object');
  }
  const record = input as Record<string, unknown>;
  if (record.type !== 'encounter.completed') {
    return malformedEvent('type must be encounter.completed');
  }

  const id = requiredString(record, 'id');
  if (!/^[A-Za-z0-9][A-Za-z0-9.-]{0,31}$/.test(id)) {
    return malformedEvent('id must be a FHIR-safe logical id of at most 32 characters');
  }
  const occurredAt = requiredString(record, 'occurredAt');
  if (!Number.isFinite(Date.parse(occurredAt))) {
    return malformedEvent('occurredAt must be a valid date-time');
  }

  return {
    id,
    type: 'encounter.completed',
    occurredAt,
    patientId: requiredString(record, 'patientId'),
    encounterId: requiredString(record, 'encounterId'),
    clinicianId: requiredString(record, 'clinicianId'),
  };
}
