import { useId, useRef, useState } from 'react';
import {
  saveUnsignedNote,
  signNote,
  templateContent,
} from './noteEditorModel';
import type { ChartNote, NoteEditorDraft } from './types';

interface NoteEditorProps {
  patientId: string;
  patientName: string;
  encounterId?: string;
  author: string;
  initialTemplate?: ChartNote['template'];
  initialContent?: string;
  initialDraft?: NoteEditorDraft;
  onDraftChange?: (draft: NoteEditorDraft) => void;
  onSaveUnsigned?: (note: ChartNote) => void;
  onSign?: (note: ChartNote) => void;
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
  const [noteId, setNoteId] = useState(initialDraft?.id ?? editorId);
  const [template, setTemplate] = useState<ChartNote['template']>(
    initialDraft?.template ?? initialTemplate,
  );
  const [content, setContent] = useState(
    () => initialDraft?.content ?? initialContent ?? templateContent(initialTemplate),
  );
  const [message, setMessage] = useState('Unsaved draft.');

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
          setMessage('Unsaved draft.');
        }}
      />

      <div className="editor-actions">
        <button
          type="button"
          onClick={() => {
            if (onSaveUnsigned) {
              onSaveUnsigned(saveUnsignedNote(noteDetails()));
              setMessage('Saved as unsigned.');
            }
          }}
        >
          Save unsigned
        </button>
        <button
          type="button"
          onClick={() => {
            if (onSign) {
              const draft = saveUnsignedNote(noteDetails());
              onSign(signNote(draft, new Date().toISOString()));
              draftSequence.current += 1;
              const nextNoteId = `${editorId}-draft-${draftSequence.current}`;
              setNoteId(nextNoteId);
              onDraftChange?.(draftDetails({ id: nextNoteId }));
              setMessage(`Signed by ${author}.`);
            }
          }}
        >
          Sign note
        </button>
      </div>
      <p role="status">{message}</p>
    </section>
  );
}
