import { useState } from 'react';
import { NoteEditor } from './components/NoteEditor';
import { PatientChart } from './components/PatientChart';
import { PatientList } from './components/PatientList';
import { ScheduleView } from './components/ScheduleView';
import type { ChartNote, NoteEditorDraft } from './components/types';
import { templateContent } from './components/noteEditorModel';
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
    </main>
  );
}
