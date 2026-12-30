import { useRef, useState } from 'react';
import { ApprovalsScreen } from './components/ApprovalsScreen';
import { NoteDrafter } from './components/NoteDrafter';
import {
  createDraftApproval,
  resolveApproval,
  type ApprovalDecision,
} from './components/approvalsModel';
import { NoteEditor } from './components/NoteEditor';
import { PatientChart } from './components/PatientChart';
import { PatientList } from './components/PatientList';
import { ScheduleView } from './components/ScheduleView';
import type { ChartNote, NoteEditorDraft } from './components/types';
import { templateContent } from './components/noteEditorModel';
import { syntheticApprovals } from './data/approvals';
import {
  syntheticAppointments,
  syntheticClinicians,
  syntheticMedications,
  syntheticNotes,
  syntheticPatients,
  syntheticProblems,
  syntheticScheduleStart,
} from './data/synthetic';

export function App() {
  const [selectedPatientId, setSelectedPatientId] = useState(syntheticPatients[0].id);
  const [activeView, setActiveView] = useState<'chart' | 'drafter' | 'approvals'>('chart');
  const [approvalItems, setApprovalItems] = useState(syntheticApprovals);
  const draftSequence = useRef(0);
  const [notes, setNotes] = useState<ChartNote[]>(syntheticNotes);
  const [drafts, setDrafts] = useState<Record<string, NoteEditorDraft>>(() => {
    const initialDrafts: Record<string, NoteEditorDraft> = {};
    const createdAt = new Date().toISOString();
    for (const candidate of syntheticPatients) {
      initialDrafts[candidate.id] = {
        id: `draft-${candidate.id}`,
        template: 'SOAP',
        content: templateContent('SOAP'),
        createdAt,
      };
    }
    return initialDrafts;
  });
  const patient =
    syntheticPatients.find((candidate) => candidate.id === selectedPatientId) ??
    syntheticPatients[0];

  function routeDraft(content: string) {
    draftSequence.current += 1;
    const item = createDraftApproval(
      `approval-local-draft-${draftSequence.current}`,
      content,
      new Date().toISOString(),
      patient.name,
    );
    setApprovalItems((currentItems) => [item, ...currentItems]);
    setActiveView('approvals');
  }

  function resolveItem(itemId: string, decision: ApprovalDecision) {
    setApprovalItems((currentItems) =>
      currentItems.map((item) =>
        item.id === itemId
          ? resolveApproval(
              item,
              decision,
              new Date().toISOString(),
              'Dr. Jordan Synthetic',
            )
          : item,
      ),
    );
  }

  function storeNote(note: ChartNote) {
    setNotes((currentNotes) => {
      const existingIndex = currentNotes.findIndex(
        (candidate) => candidate.id === note.id && candidate.patientId === note.patientId,
      );
      if (existingIndex === -1) {
        return [...currentNotes, note];
      }
      return currentNotes.map((candidate, index) =>
        index === existingIndex ? note : candidate,
      );
    });
  }

  return (
    <main>
      <header>
        <h1>Practice OS</h1>
        <p>Local-first behavioral-health practice operations.</p>
        <p>Synthetic data only. Clinical actions require clinician sign-off.</p>
      </header>

      <nav className="practice-nav" aria-label="Practice views">
        <button
          type="button"
          aria-current={activeView === 'chart' ? 'page' : undefined}
          onClick={() => setActiveView('chart')}
        >
          Chart
        </button>
        <button
          type="button"
          aria-current={activeView === 'drafter' ? 'page' : undefined}
          onClick={() => setActiveView('drafter')}
        >
          Note drafter
        </button>
        <button
          type="button"
          aria-current={activeView === 'approvals' ? 'page' : undefined}
          onClick={() => setActiveView('approvals')}
        >
          Approvals
        </button>
      </nav>

      {activeView === 'chart' ? (
        <>
          <div className="workspace">
            <PatientList
              patients={syntheticPatients}
              selectedPatientId={patient.id}
              onSelectPatient={setSelectedPatientId}
            />
            <div className="patient-workspace">
              <PatientChart
                patient={patient}
                problems={syntheticProblems}
                medications={syntheticMedications}
                notes={notes}
              />
              <NoteEditor
                key={patient.id}
                patientId={patient.id}
                patientName={patient.name}
                author="Dr. Jordan Synthetic"
                initialDraft={drafts[patient.id]}
                onDraftChange={(draft) =>
                  setDrafts((currentDrafts) => ({
                    ...currentDrafts,
                    [patient.id]: draft,
                  }))
                }
                onSaveUnsigned={storeNote}
                onSign={storeNote}
              />
            </div>
          </div>

          <ScheduleView
            startDate={syntheticScheduleStart}
            appointments={syntheticAppointments}
            patients={syntheticPatients}
            clinicians={syntheticClinicians}
          />
        </>
      ) : activeView === 'drafter' ? (
        <NoteDrafter key={patient.id} onDraft={routeDraft} />
      ) : (
        <ApprovalsScreen
          items={approvalItems}
          onApprove={(itemId) => resolveItem(itemId, 'approved')}
          onReject={(itemId) => resolveItem(itemId, 'rejected')}
        />
      )}
    </main>
  );
}
