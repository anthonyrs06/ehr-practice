import {
  AgentContractError,
  parseAgentEvent,
  type AgentApprovalTask,
  type AgentCommand,
  type AgentCommandResult,
  type AgentDispatchResult,
  type AgentEvent,
  type AgentOutput,
  type AgentResult,
  type LocalAgentEventBridgeOptions,
} from './contracts';

const commandTypes: AgentCommand['type'][] = ['draft-note', 'suggest-coding', 'create-follow-up'];
const approvalTaskSystem = 'https://example.org/fhir/agent/approval';

function eventFingerprint(event: AgentEvent): string {
  return JSON.stringify([
    event.type,
    event.occurredAt,
    event.patientId,
    event.encounterId,
    event.clinicianId,
  ]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function malformedResult(message: string): never {
  throw new AgentContractError('MALFORMED_RESULT', message);
}

function outputString(record: Record<string, unknown>, field: string): string {
  const value = record[field];
  if (typeof value !== 'string' || value.trim() === '') {
    return malformedResult(`${field} must be a non-empty string`);
  }
  return value;
}

function parseAgentOutput(input: unknown): AgentOutput {
  if (!isRecord(input) || typeof input.type !== 'string') {
    return malformedResult('Agent output must be an object with a type');
  }
  if (input.type === 'draft-note') {
    const template = input.template;
    if (template !== 'SOAP' && template !== 'DAP') {
      return malformedResult('Draft-note template must be SOAP or DAP');
    }
    return { type: 'draft-note', template, content: outputString(input, 'content') };
  }
  if (input.type === 'coding-suggestions') {
    if (!Array.isArray(input.suggestions) || input.suggestions.length === 0) {
      return malformedResult('Coding suggestions must be a non-empty array');
    }
    const suggestions = input.suggestions.map((value) => {
      if (!isRecord(value)) return malformedResult('Each coding suggestion must be an object');
      const code = outputString(value, 'code');
      const display = outputString(value, 'display');
      if (value.confidence === undefined) return { code, display };
      if (typeof value.confidence !== 'number' || !Number.isFinite(value.confidence)
        || value.confidence < 0 || value.confidence > 1) {
        return malformedResult('Coding suggestion confidence must be between 0 and 1');
      }
      return { code, display, confidence: value.confidence };
    });
    return { type: 'coding-suggestions', suggestions };
  }
  if (input.type === 'follow-up') {
    const title = outputString(input, 'title');
    const description = outputString(input, 'description');
    if (input.dueOn !== undefined) {
      if (typeof input.dueOn !== 'string' || !Number.isFinite(Date.parse(input.dueOn))) {
        return malformedResult('Follow-up dueOn must be a valid date');
      }
      return { type: 'follow-up', title, description, dueOn: input.dueOn };
    }
    return { type: 'follow-up', title, description };
  }
  throw new AgentContractError('COMMAND_OUTPUT_MISMATCH', `Unsupported output type ${input.type}`);
}

export class LocalAgentEventBridge {
  private readonly commandsByEvent = new Map<string, AgentCommand[]>();
  private readonly commandsById = new Map<string, AgentCommand>();
  private readonly fingerprintsByEvent = new Map<string, string>();
  private readonly resultsByCommand = new Map<string, AgentCommandResult>();
  private readonly tasksById = new Map<string, AgentApprovalTask>();
  private readonly commandByTask = new Map<string, string>();
  private readonly now: () => Date;

  constructor(options: LocalAgentEventBridgeOptions = {}) {
    this.now = options.now ?? (() => new Date());
  }

  dispatch(input: unknown): AgentDispatchResult {
    const event: AgentEvent = parseAgentEvent(input);
    const fingerprint = eventFingerprint(event);
    const existingFingerprint = this.fingerprintsByEvent.get(event.id);
    if (existingFingerprint && existingFingerprint !== fingerprint) {
      throw new AgentContractError('EVENT_CONFLICT', `Event ${event.id} was already routed with different content`);
    }
    const existing = this.commandsByEvent.get(event.id);
    if (existing) return { status: 'routed', commands: existing, duplicate: true };

    const commands = commandTypes.map((type) => ({
      id: `${event.id}.${type}`,
      eventId: event.id,
      type,
      patientId: event.patientId,
      encounterId: event.encounterId,
      clinicianId: event.clinicianId,
      requiresApproval: true as const,
    }));
    this.commandsByEvent.set(event.id, commands);
    for (const command of commands) this.commandsById.set(command.id, command);
    this.fingerprintsByEvent.set(event.id, fingerprint);
    return { status: 'routed', commands, duplicate: false };
  }

  receiveResult(input: unknown): AgentCommandResult {
    if (!isRecord(input) || typeof input.commandId !== 'string' || input.commandId === '') {
      throw new AgentContractError('MALFORMED_RESULT', 'Result must include a commandId');
    }
    const command = this.commandsById.get(input.commandId);
    if (!command) {
      throw new AgentContractError('UNKNOWN_COMMAND', `Unknown command ${input.commandId}`);
    }
    if (this.resultsByCommand.get(command.id)?.status === 'cancelled') {
      throw new AgentContractError('COMMAND_CANCELLED', `Command ${command.id} was cancelled`);
    }
    const output = parseAgentOutput(input.output);
    const expectedOutputType = {
      'draft-note': 'draft-note',
      'suggest-coding': 'coding-suggestions',
      'create-follow-up': 'follow-up',
    } as const;
    if (output.type !== expectedOutputType[command.type]) {
      throw new AgentContractError(
        'COMMAND_OUTPUT_MISMATCH',
        `Output type ${output.type} does not match command ${command.type}`,
      );
    }
    const resultInput: AgentResult = { commandId: command.id, output };
    const authoredOn = this.now().toISOString();
    const task: AgentApprovalTask = {
      resourceType: 'Task',
      id: `${command.id}.approval`,
      identifier: [{ system: approvalTaskSystem, value: command.id }],
      status: 'requested',
      intent: 'order',
      code: { text: 'Clinician approval required' },
      description: `Clinician approval required for ${command.type}`,
      for: { reference: `Patient/${command.patientId}` },
      focus: { reference: `Encounter/${command.encounterId}` },
      owner: { reference: `Practitioner/${command.clinicianId}` },
      authoredOn,
      lastModified: authoredOn,
      input: [
        { type: { text: 'agent-command' }, valueString: resultInput.commandId },
        { type: { text: 'agent-output' }, valueString: JSON.stringify(output) },
      ],
      note: [{ text: 'Synthetic agent output requires clinician sign-off.', time: authoredOn }],
    };
    const result: AgentCommandResult = {
      commandId: command.id,
      eventId: command.eventId,
      status: 'approval_required',
      output,
      task,
    };
    this.resultsByCommand.set(command.id, result);
    this.tasksById.set(task.id, task);
    this.commandByTask.set(task.id, command.id);
    return result;
  }

  approveTask(taskId: string, clinicianId: string): AgentCommandResult {
    const commandId = this.commandByTask.get(taskId);
    const task = this.tasksById.get(taskId);
    if (!commandId || !task) {
      throw new AgentContractError('UNKNOWN_TASK', `Unknown approval Task ${taskId}`);
    }
    const current = this.resultsByCommand.get(commandId);
    if (current?.status !== 'approval_required' || task.status !== 'requested') {
      throw new AgentContractError('APPROVAL_ALREADY_RESOLVED', `Approval Task ${taskId} is already resolved`);
    }
    const command = this.commandsById.get(commandId);
    if (!command) throw new AgentContractError('UNKNOWN_COMMAND', `Unknown command ${commandId}`);

    const decidedAt = this.now().toISOString();
    const updatedTask: AgentApprovalTask = {
      ...task,
      status: 'completed',
      lastModified: decidedAt,
      note: [
        ...task.note,
        { text: 'Clinician approved the agent output.', authorString: clinicianId, time: decidedAt },
      ],
    };
    const result: AgentCommandResult = {
      commandId,
      eventId: command.eventId,
      status: 'completed',
      output: current.output,
      task: updatedTask,
      decidedBy: clinicianId,
      decidedAt,
    };
    this.tasksById.set(taskId, updatedTask);
    this.resultsByCommand.set(commandId, result);
    return result;
  }

  rejectTask(taskId: string, clinicianId: string, reason: string): AgentCommandResult {
    const commandId = this.commandByTask.get(taskId);
    const task = this.tasksById.get(taskId);
    if (!commandId || !task) {
      throw new AgentContractError('UNKNOWN_TASK', `Unknown approval Task ${taskId}`);
    }
    const current = this.resultsByCommand.get(commandId);
    if (current?.status !== 'approval_required' || task.status !== 'requested') {
      throw new AgentContractError('APPROVAL_ALREADY_RESOLVED', `Approval Task ${taskId} is already resolved`);
    }
    const command = this.commandsById.get(commandId);
    if (!command) throw new AgentContractError('UNKNOWN_COMMAND', `Unknown command ${commandId}`);

    const decidedAt = this.now().toISOString();
    const updatedTask: AgentApprovalTask = {
      ...task,
      status: 'rejected',
      lastModified: decidedAt,
      note: [
        ...task.note,
        { text: `Clinician rejected the agent output: ${reason}`, authorString: clinicianId, time: decidedAt },
      ],
    };
    const result: AgentCommandResult = {
      commandId,
      eventId: command.eventId,
      status: 'rejected',
      output: current.output,
      task: updatedTask,
      reason,
      decidedBy: clinicianId,
      decidedAt,
    };
    this.tasksById.set(taskId, updatedTask);
    this.resultsByCommand.set(commandId, result);
    return result;
  }

  cancelCommand(commandId: string, reason: string): AgentCommandResult {
    const command = this.commandsById.get(commandId);
    if (!command) throw new AgentContractError('UNKNOWN_COMMAND', `Unknown command ${commandId}`);
    const current = this.resultsByCommand.get(commandId);
    if (current && current.status !== 'approval_required') {
      throw new AgentContractError('APPROVAL_ALREADY_RESOLVED', `Command ${commandId} has no pending approval`);
    }
    if (!current) {
      const result: AgentCommandResult = {
        commandId,
        eventId: command.eventId,
        status: 'cancelled',
        reason,
        cancelledAt: this.now().toISOString(),
      };
      this.resultsByCommand.set(commandId, result);
      return result;
    }

    const cancelledAt = this.now().toISOString();
    const updatedTask: AgentApprovalTask = {
      ...current.task,
      status: 'cancelled',
      lastModified: cancelledAt,
      note: [...current.task.note, { text: `Command cancelled: ${reason}`, time: cancelledAt }],
    };
    const result: AgentCommandResult = {
      commandId,
      eventId: command.eventId,
      status: 'cancelled',
      reason,
      cancelledAt,
      output: current.output,
      task: updatedTask,
    };
    this.tasksById.set(updatedTask.id, updatedTask);
    this.resultsByCommand.set(commandId, result);
    return result;
  }

  getCommandResult(commandId: string): AgentCommandResult | undefined {
    return this.resultsByCommand.get(commandId);
  }

  listApprovalTasks(): AgentApprovalTask[] {
    return Array.from(this.tasksById.values());
  }
}
