import { useId, useState } from 'react';
import {
  saveUnsignedNote,
  signNote,
  templateContent,
} from './noteEditorModel';
import type { ChartNote } from './types';

interface NoteEditorProps {
  patientId: string;
  patientName: string;
  encounterId?: string;
  author: string;
  initialTemplate?: ChartNote['template'];
  initialContent?: string;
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
  onSaveUnsigned,
  onSign,
}: NoteEditorProps) {
  const editorId = useId();
  const [createdAt] = useState(() => new Date().toISOString());
  const [template, setTemplate] = useState<ChartNote['template']>(initialTemplate);
  const [content, setContent] = useState(
    () => initialContent ?? templateContent(initialTemplate),
  );
  const [message, setMessage] = useState('Unsaved draft.');

  function noteDetails() {
    return {
      id: editorId,
      patientId,
      encounterId,
      template,
      content,
      author,
      createdAt,
    };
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
          setContent(templateContent(nextTemplate));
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
          setContent(event.target.value);
          setMessage('Unsaved draft.');
        }}
      />

      <div className="editor-actions">
        <button
          type="button"
          onClick={() => {
            onSaveUnsigned?.(saveUnsignedNote(noteDetails()));
            setMessage('Saved as unsigned.');
          }}
        >
          Save unsigned
        </button>
        <button
          type="button"
          onClick={() => {
            const draft = saveUnsignedNote(noteDetails());
            onSign?.(signNote(draft, new Date().toISOString()));
            setMessage(`Signed by ${author}.`);
          }}
        >
          Sign note
        </button>
      </div>
      <p role="status">{message}</p>
    </section>
  );
}
