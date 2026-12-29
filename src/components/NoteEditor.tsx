import { useId, useRef, useState } from 'react';
import {
  saveUnsignedNote,
  signNote,
  templateContent,
} from './noteEditorModel';
import type { ChartNote, NoteEditorDraft } from './types';

type NoteCallback = (note: ChartNote) => ChartNote | void | Promise<ChartNote | void>;

interface NoteEditorProps {
  patientId: string;
  patientName: string;
  encounterId?: string;
  author: string;
  initialTemplate?: ChartNote['template'];
  initialContent?: string;
  initialDraft?: NoteEditorDraft;
  onDraftChange?: (draft: NoteEditorDraft) => void;
  onSaveUnsigned?: NoteCallback;
  onSign?: NoteCallback;
}

export function NoteEditor({
  patientId,
  patientName,
  encounterId,
  author,
  initialTemplate = 'SOAP',
  initialContent,
  initialDraft,
  onDraftChange,
  onSaveUnsigned,
  onSign,
}: NoteEditorProps) {
  const editorId = useId();
  const draftSequence = useRef(0);
  const [createdAt] = useState(
    () => initialDraft?.createdAt ?? new Date().toISOString(),
  );
  const [noteId, setNoteId] = useState(initialDraft?.id ?? `draft-${editorId}`);
  const [template, setTemplate] = useState<ChartNote['template']>(
    initialDraft?.template ?? initialTemplate,
  );
  const [content, setContent] = useState(
    () => initialDraft?.content ?? initialContent ?? templateContent(initialTemplate),
  );
  const [message, setMessage] = useState('Unsaved draft.');
  const [error, setError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<'save' | 'sign' | null>(null);

  function noteDetails() {
    return {
      id: noteId,
      patientId,
      encounterId,
      template,
      content,
      author,
      createdAt,
    };
  }

  function draftDetails(overrides: Partial<NoteEditorDraft> = {}): NoteEditorDraft {
    return { id: noteId, template, content, createdAt, ...overrides };
  }

  async function handleSaveUnsigned() {
    if (!onSaveUnsigned || pendingAction) return;
    setPendingAction('save');
    setError(null);
    setMessage('Saving unsigned note…');
    try {
      const saved = await onSaveUnsigned(saveUnsignedNote(noteDetails()));
      if (saved) {
        setNoteId(saved.id);
        onDraftChange?.(draftDetails({ id: saved.id }));
      }
      setMessage('Saved as unsigned.');
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : 'The FHIR request failed.';
      setError(`Unable to save note: ${detail}`);
      setMessage('Note was not saved.');
    } finally {
      setPendingAction(null);
    }
  }

  async function handleSign() {
    if (!onSign || pendingAction) return;
    setPendingAction('sign');
    setError(null);
    setMessage('Signing note…');
    try {
      const draft = saveUnsignedNote(noteDetails());
      await onSign(signNote(draft, new Date().toISOString()));
      draftSequence.current += 1;
      const nextNoteId = `draft-${editorId}-${draftSequence.current}`;
      setNoteId(nextNoteId);
      onDraftChange?.(draftDetails({ id: nextNoteId }));
      setMessage(`Signed by ${author}.`);
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : 'The FHIR request failed.';
      setError(`Unable to sign note: ${detail}`);
      setMessage('Note was not signed.');
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <section className="note-editor" aria-labelledby={`${editorId}-heading`}>
      <h2 id={`${editorId}-heading`}>SOAP/DAP note editor</h2>
      <p>
        {patientName} · Synthetic note editor
      </p>

      <label htmlFor={`${editorId}-template`}>Note template</label>
      <select
        id={`${editorId}-template`}
        value={template}
        onChange={(event) => {
          const nextTemplate: ChartNote['template'] =
            event.target.value === 'DAP' ? 'DAP' : 'SOAP';
          setTemplate(nextTemplate);
          onDraftChange?.(draftDetails({ template: nextTemplate }));
          setError(null);
          setMessage('Template changed. Unsaved draft.');
        }}
      >
        <option value="SOAP">SOAP</option>
        <option value="DAP">DAP</option>
      </select>

      <label htmlFor={`${editorId}-content`}>Note content</label>
      <textarea
        id={`${editorId}-content`}
        rows={16}
        value={content}
        onChange={(event) => {
          const nextContent = event.target.value;
          setContent(nextContent);
          onDraftChange?.(draftDetails({ content: nextContent }));
          setError(null);
          setMessage('Unsaved draft.');
        }}
      />

      <div className="editor-actions" aria-busy={pendingAction !== null}>
        <button
          type="button"
          disabled={pendingAction !== null}
          onClick={() => void handleSaveUnsigned()}
        >
          Save unsigned
        </button>
        <button
          type="button"
          disabled={pendingAction !== null}
          onClick={() => void handleSign()}
        >
          Sign note
        </button>
      </div>
      {error ? <p role="alert">{error}</p> : <p role="status">{message}</p>}
    </section>
  );
}
