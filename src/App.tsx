import { useEffect, useState } from 'react';
import { NoteEditor } from './components/NoteEditor';
import { PatientChart } from './components/PatientChart';
import { PatientList } from './components/PatientList';
import { ScheduleView } from './components/ScheduleView';
import type { Appointment, ChartNote, NoteEditorDraft } from './components/types';
import { templateContent } from './components/noteEditorModel';
import { FhirChartApi } from './fhir/api';
import type { ChartApi, PatientChartData, WorkspaceData } from './fhir/types';

export interface AppProps {
  api?: ChartApi;
}

function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : 'The synthetic FHIR gateway request failed.';
}

function makeDraft(patientId: string): NoteEditorDraft {
  return {
    id: `draft-${patientId}`,
    template: 'SOAP',
    content: templateContent('SOAP'),
    createdAt: new Date().toISOString(),
  };
}

function scheduleStart(appointments: Appointment[]): string {
  const firstStart = appointments.map((appointment) => appointment.start).sort()[0];
  return firstStart?.slice(0, 10) ?? new Date().toISOString().slice(0, 10);
}

export function App(props: AppProps) {
  const { api } = props;
  const [defaultApi] = useState(() => new FhirChartApi());
  const chartApi = api ?? defaultApi;
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [chart, setChart] = useState<PatientChartData | null>(null);
  const [drafts, setDrafts] = useState<Record<string, NoteEditorDraft>>({});
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [chartLoading, setChartLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [chartError, setChartError] = useState<string | null>(null);
  const [workspaceRetry, setWorkspaceRetry] = useState(0);
  const [chartRetry, setChartRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    chartApi.loadWorkspace().then((data) => {
      if (cancelled) return;
      setWorkspace(data);
      const firstPatientId = data.patients[0]?.id ?? '';
      setChart(null);
      setChartLoading(Boolean(firstPatientId));
      setChartError(null);
      setSelectedPatientId((current) => current || firstPatientId);
      setDrafts((current) => {
        const next = { ...current };
        for (const candidate of data.patients) {
          if (!next[candidate.id]) next[candidate.id] = makeDraft(candidate.id);
        }
        return next;
      });
      setWorkspaceLoading(false);
    }).catch((error: unknown) => {
      if (cancelled) return;
      setWorkspaceError(messageFor(error));
      setWorkspaceLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [chartApi, workspaceRetry]);

  useEffect(() => {
    if (!selectedPatientId) return;
    let cancelled = false;
    chartApi.loadPatientChart(selectedPatientId).then((data) => {
      if (cancelled) return;
      setChart(data);
      setChartLoading(false);
    }).catch((error: unknown) => {
      if (cancelled) return;
      setChartError(messageFor(error));
      setChartLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [chartApi, chartRetry, selectedPatientId]);

  function selectPatient(patientId: string) {
    if (patientId === selectedPatientId) return;
    setChart(null);
    setChartError(null);
    setChartLoading(Boolean(patientId));
    setSelectedPatientId(patientId);
  }

  function retryChart() {
    setChart(null);
    setChartError(null);
    setChartLoading(Boolean(selectedPatientId));
    setChartRetry((value) => value + 1);
  }

  function retryWorkspace() {
    setWorkspaceError(null);
    setWorkspaceLoading(true);
    setWorkspaceRetry((value) => value + 1);
  }

  function storeNote(note: ChartNote) {
    const upsert = (notes: ChartNote[]) => {
      const index = notes.findIndex(
        (candidate) => candidate.id === note.id && candidate.patientId === note.patientId,
      );
      return index === -1
        ? [...notes, note]
        : notes.map((candidate, candidateIndex) => candidateIndex === index ? note : candidate);
    };
    setChart((current) => current?.patient.id === note.patientId
      ? { ...current, notes: upsert(current.notes) }
      : current);
    setWorkspace((current) => current ? { ...current, notes: upsert(current.notes) } : current);
  }

  async function saveNote(note: ChartNote): Promise<ChartNote> {
    const saved = await chartApi.saveNote(note);
    storeNote(saved);
    return saved;
  }

  async function signNote(note: ChartNote): Promise<ChartNote> {
    const signed = await chartApi.signNote(note);
    storeNote(signed);
    return signed;
  }

  const patients = workspace?.patients ?? [];
  const appointments = workspace?.appointments ?? [];

  return (
    <main>
      <header>
        <h1>Practice OS</h1>
        <p>Local-first behavioral-health practice operations.</p>
        <p>Synthetic data only. Clinical actions require clinician sign-off.</p>
      </header>

      {workspaceLoading ? <p role="status">Loading synthetic patients…</p> : null}
      {workspaceError ? (
        <p role="alert">
          Unable to load the synthetic chart: {workspaceError}{' '}
          <button type="button" onClick={retryWorkspace}>Retry</button>
        </p>
      ) : null}

      <div className="workspace">
        <PatientList
          patients={patients}
          selectedPatientId={selectedPatientId}
          onSelectPatient={selectPatient}
        />
        <div className="patient-workspace">
          {chartLoading ? <p role="status">Loading selected chart…</p> : null}
          {chartError ? (
            <p role="alert">
              Unable to load the selected chart: {chartError}{' '}
              <button type="button" onClick={retryChart}>Retry chart</button>
            </p>
          ) : null}
          {chart ? (
            <>
              <PatientChart
                patient={chart.patient}
                problems={chart.problems}
                medications={chart.medications}
                notes={chart.notes}
              />
              <NoteEditor
                key={chart.patient.id}
                patientId={chart.patient.id}
                patientName={chart.patient.name}
                author={workspace?.clinicians[0]?.name ?? 'Dr. Jordan Synthetic'}
                initialDraft={drafts[chart.patient.id]}
                onDraftChange={(draft) =>
                  setDrafts((currentDrafts) => ({
                    ...currentDrafts,
                    [chart.patient.id]: draft,
                  }))
                }
                onSaveUnsigned={saveNote}
                onSign={signNote}
              />
            </>
          ) : null}
          {!chartLoading && !chartError && !chart && !workspaceLoading && patients.length === 0
            ? <p>No synthetic patients found.</p>
            : null}
        </div>
      </div>

      <ScheduleView
        startDate={scheduleStart(appointments)}
        appointments={appointments}
        patients={patients}
        clinicians={workspace?.clinicians ?? []}
      />
    </main>
  );
}
