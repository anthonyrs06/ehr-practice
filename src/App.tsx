import { useEffect, useRef, useState } from 'react';
import { ApprovalsScreen } from './components/ApprovalsScreen';
import { NoteDrafter } from './components/NoteDrafter';
import { NoteEditor } from './components/NoteEditor';
import { PatientChart } from './components/PatientChart';
import { PatientList } from './components/PatientList';
import { ScheduleView } from './components/ScheduleView';
import {
  createDraftApproval,
  resolveApproval,
} from './components/approvalsModel';
import type { ChartNote, NoteEditorDraft, Patient } from './components/types';
import {
  syntheticAppointments,
  syntheticClinicians,
  syntheticNotes,
  syntheticPatients,
  syntheticProblems,
  syntheticScheduleStart,
  syntheticMedications,
} from './data/synthetic';
import { syntheticApprovals } from './data/approvals';
import type { ChartApi, PatientChartData, WorkspaceData } from './fhir/types';

export interface AppProps {
  api?: ChartApi;
}

type ActiveView = 'chart' | 'drafter' | 'approvals';

function messageFor(error: unknown): string {
  return error instanceof Error ? error.message : 'Synthetic gateway request failed.';
}

function draftsForPatients(patients: Patient[]): Record<string, NoteEditorDraft> {
  return Object.fromEntries(patients.map((patient) => [patient.id, {
    id: `draft-${patient.id}`,
    isLocal: true,
    template: 'SOAP' as const,
    content: 'Synthetic draft for review.',
    createdAt: '2026-12-28T12:00:00.000Z',
  }]));
}

const syntheticWorkspace: WorkspaceData = {
  patients: syntheticPatients,
  problems: syntheticProblems,
  medications: syntheticMedications,
  notes: syntheticNotes,
  appointments: syntheticAppointments,
  clinicians: syntheticClinicians,
};

function syntheticChartFor(patientId: string): PatientChartData {
  const patient = syntheticPatients.find((candidate) => candidate.id === patientId)
    ?? syntheticPatients[0];
  return {
    patient,
    problems: syntheticProblems.filter((problem) => problem.patientId === patient.id),
    medications: syntheticMedications.filter((medication) => medication.patientId === patient.id),
    notes: syntheticNotes.filter((note) => note.patientId === patient.id),
    appointments: syntheticAppointments.filter((appointment) => appointment.patientId === patient.id),
  };
}

export function App({ api }: AppProps) {
  const chartApi = api ?? null;
  const [activeView, setActiveView] = useState<ActiveView>('chart');
  const [workspace, setWorkspace] = useState<WorkspaceData | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [chart, setChart] = useState<PatientChartData | null>(null);
  const [drafts, setDrafts] = useState<Record<string, NoteEditorDraft>>({});
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [workspaceRetry, setWorkspaceRetry] = useState(0);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartError, setChartError] = useState<string | null>(null);
  const [chartRetry, setChartRetry] = useState(0);
  const [approvalItems, setApprovalItems] = useState(syntheticApprovals);
  const draftSequence = useRef(0);

  const patient = workspace?.patients.find((candidate) => candidate.id === selectedPatientId)
    ?? (!api ? syntheticPatients.find((candidate) => candidate.id === selectedPatientId) : undefined);

  useEffect(() => {
    if (chartApi) return undefined;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      const firstPatientId = syntheticPatients[0].id;
      setWorkspace(syntheticWorkspace);
      setSelectedPatientId((current) => current || firstPatientId);
      setChart((current) => current ?? syntheticChartFor(firstPatientId));
      setDrafts((current) => (
        Object.keys(current).length > 0 ? current : draftsForPatients(syntheticPatients)
      ));
      setWorkspaceError(null);
      setWorkspaceLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [chartApi]);

  useEffect(() => {
    if (!chartApi) return undefined;
    let cancelled = false;
    chartApi.loadWorkspace().then((data) => {
      if (cancelled) return;
      setWorkspace(data);
      const firstPatientId = data.patients[0]?.id ?? '';
      setChartLoading(Boolean(firstPatientId));
      setChartError(null);
      setSelectedPatientId((current) => current || firstPatientId);
      setDrafts((current) => {
        const next = { ...current };
        for (const candidate of data.patients) {
          next[candidate.id] ??= {
            id: `draft-${candidate.id}`,
            isLocal: true,
            template: 'SOAP',
            content: 'Synthetic draft for review.',
            createdAt: new Date().toISOString(),
          };
        }
        return next;
      });
      setWorkspaceError(null);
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
    if (!chartApi || !selectedPatientId) return undefined;
    let cancelled = false;
    chartApi.loadPatientChart(selectedPatientId).then((data) => {
      if (cancelled) return;
      setChart(data);
      setChartError(null);
      setChartLoading(false);
    }).catch((error: unknown) => {
      if (cancelled) return;
      setChartError(messageFor(error));
      setChartLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [chartApi, selectedPatientId, chartRetry]);

  function selectPatient(patientId: string) {
    if (patientId === selectedPatientId) return;
    setSelectedPatientId(patientId);
    setChart(api ? null : syntheticChartFor(patientId));
    setChartError(null);
    setChartLoading(Boolean(api && patientId));
  }

  function retryChart() {
    setChart(api ? null : syntheticChartFor(selectedPatientId));
    setChartError(null);
    setChartLoading(Boolean(api && selectedPatientId));
    setChartRetry((attempt) => attempt + 1);
  }

  function retryWorkspace() {
    setWorkspaceError(null);
    setWorkspaceLoading(Boolean(api));
    setWorkspaceRetry((attempt) => attempt + 1);
  }

  function storeNote(note: ChartNote) {
    setChart((current) => (current ? { ...current, notes: [...current.notes, note] } : current));
    setWorkspace((current) => (current ? { ...current, notes: [...current.notes, note] } : current));
  }

  async function saveNote(note: ChartNote): Promise<ChartNote> {
    if (!chartApi) {
      storeNote(note);
      return note;
    }
    const saved = await chartApi.saveNote(note);
    storeNote(saved);
    return saved;
  }

  async function signNote(note: ChartNote): Promise<ChartNote> {
    if (!chartApi) {
      storeNote(note);
      return note;
    }
    const saved = await chartApi.signNote(note);
    storeNote(saved);
    return saved;
  }

  function routeDraft(content: string) {
    if (!patient) return;
    draftSequence.current += 1;
    const id = `AI-draft-${draftSequence.current}`;
    setApprovalItems((current) => [
      createDraftApproval(id, content, new Date().toISOString(), patient.name),
      ...current,
    ]);
    setActiveView('approvals');
  }

  function handleApprove(itemId: string) {
    setApprovalItems((current) => current.map((item) =>
      item.id === itemId
        ? resolveApproval(item, 'approved', new Date().toISOString(), 'Dr. Jordan Synthetic')
        : item,
    ));
  }

  function handleReject(itemId: string) {
    setApprovalItems((current) => current.map((item) =>
      item.id === itemId
        ? resolveApproval(item, 'rejected', new Date().toISOString(), 'Dr. Jordan Synthetic')
        : item,
    ));
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <h1>Practice OS</h1>
        <p>Synthetic data only · Behavioral-health workspace</p>
      </header>
      <nav className="app-nav" aria-label="Workspace views">
        <button type="button" onClick={() => setActiveView('chart')}>Chart</button>
        <button type="button" onClick={() => setActiveView('drafter')}>Note drafter</button>
        <button type="button" onClick={() => setActiveView('approvals')}>Approvals</button>
      </nav>

      {activeView === 'chart' ? (
        <main>
          {workspaceLoading ? <p role="status">Synthetic patients: Loading synthetic patients…</p> : null}
          {workspaceError ? (
            <div role="alert">
              <p>{workspaceError}</p>
              <button type="button" onClick={retryWorkspace}>Retry workspace</button>
            </div>
          ) : null}
          {workspace ? (
            <div className="workspace-layout">
              <PatientList
                patients={workspace.patients}
                selectedPatientId={selectedPatientId}
                onSelectPatient={selectPatient}
              />
              <section aria-labelledby="chart-heading">
                <h2 id="chart-heading">Patient chart</h2>
                {chartLoading ? <p role="status">Loading chart…</p> : null}
                {chartError ? (
                  <div role="alert">
                    <p>{chartError}</p>
                    <button type="button" onClick={retryChart}>Retry chart</button>
                  </div>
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
                      encounterId={chart.notes[0]?.encounterId}
                      author="Dr. Jordan Synthetic"
                      initialDraft={drafts[chart.patient.id]}
                      onDraftChange={(draft) => {
                        setDrafts((current) => ({ ...current, [chart.patient.id]: draft }));
                      }}
                      onSaveUnsigned={saveNote}
                      onSign={signNote}
                    />
                  </>
                ) : !chartLoading && !chartError ? (
                  <p>Select a synthetic patient to open their chart.</p>
                ) : null}
              </section>
            </div>
          ) : !workspaceLoading && !workspaceError ? (
            <p role="status">No synthetic workspace is available.</p>
          ) : null}
          <ScheduleView
            startDate={syntheticScheduleStart}
            appointments={workspace?.appointments ?? syntheticAppointments}
            patients={workspace?.patients ?? syntheticPatients}
            clinicians={workspace?.clinicians ?? syntheticClinicians}
          />
        </main>
      ) : null}

      {activeView === 'drafter' ? (
        <main>
          {patient ? (
            <NoteDrafter key={patient.id} onDraft={routeDraft} />
          ) : (
            <p role="status">Loading synthetic patient for the local drafter…</p>
          )}
        </main>
      ) : null}

      {activeView === 'approvals' ? (
        <main>
          <ApprovalsScreen
            items={approvalItems}
            onApprove={handleApprove}
            onReject={handleReject}
          />
        </main>
      ) : null}
    </div>
  );
}
