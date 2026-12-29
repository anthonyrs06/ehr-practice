import { useId, useState, type FormEvent } from 'react';
import {
  draftNoteWithOllama,
  OLLAMA_ORIGIN,
  type OllamaDraftConfig,
} from '../api/ollama';

export type NoteDraftFunction = (
  transcript: string,
  config: OllamaDraftConfig,
) => Promise<string>;

interface NoteDrafterProps {
  initialTranscript?: string;
  draftNote?: NoteDraftFunction;
  onDraft: (content: string) => void;
}

const syntheticTranscript = `Clinician: Synthetic patient reports improved sleep and no new symptoms.
Patient: Synthetic patient confirms the care plan is clear.`;

export function NoteDrafter({
  initialTranscript = syntheticTranscript,
  draftNote = draftNoteWithOllama,
  onDraft,
}: NoteDrafterProps) {
  const editorId = useId();
  const [model, setModel] = useState('mistral-5-nano:latest');
  const [timeoutMs, setTimeoutMs] = useState('30000');
  const [transcript, setTranscript] = useState(initialTranscript);
  const [draft, setDraft] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('Draft locally; no cloud model API is used.');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isDrafting) return;
    setIsDrafting(true);
    setError(null);
    setDraft('');
    setMessage('Drafting with local Ollama…');
    try {
      const content = await draftNote(transcript, {
        model,
        timeoutMs: Number(timeoutMs),
      });
      setDraft(content);
      onDraft(content);
      setMessage('Draft created locally and routed to Approvals as unsigned.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Local draft failed.');
      setMessage('Draft failed. Nothing was routed to Approvals.');
    } finally {
      setIsDrafting(false);
    }
  }

  return (
    <section className="note-drafter" aria-labelledby={`${editorId}-heading`}>
      <h2 id={`${editorId}-heading`}>Local Ollama note drafter</h2>
      <p>
        Synthetic data only. Requests go only to {OLLAMA_ORIGIN}; no cloud model
        API or real patient data is used.
      </p>
      <form onSubmit={handleSubmit}>
        <label htmlFor={`${editorId}-model`}>Ollama model</label>
        <input
          id={`${editorId}-model`}
          value={model}
          onChange={(event) => setModel(event.target.value)}
        />

        <label htmlFor={`${editorId}-timeout`}>Timeout (ms)</label>
        <input
          id={`${editorId}-timeout`}
          type="number"
          min="1"
          step="1"
          value={timeoutMs}
          onChange={(event) => setTimeoutMs(event.target.value)}
        />

        <label htmlFor={`${editorId}-transcript`}>Synthetic session transcript</label>
        <textarea
          id={`${editorId}-transcript`}
          rows={8}
          value={transcript}
          onChange={(event) => setTranscript(event.target.value)}
        />

        <button type="submit" disabled={isDrafting}>
          {isDrafting ? 'Drafting…' : 'Draft note locally'}
        </button>
      </form>
      {error ? <p role="alert">{error}</p> : null}
      <p role="status">{message}</p>
      <section aria-labelledby={`${editorId}-draft-heading`}>
        <h3 id={`${editorId}-draft-heading`}>Local draft</h3>
        {draft ? <pre>{draft}</pre> : <p>No draft yet.</p>}
      </section>
    </section>
  );
}
