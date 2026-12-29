import type { ChartNote, Medication, Patient, Problem } from './types';

interface PatientChartProps {
  patient: Patient;
  problems: Problem[];
  medications: Medication[];
  notes: ChartNote[];
}

export function PatientChart({
  patient,
  problems,
  medications,
  notes,
}: PatientChartProps) {
  const patientProblems = problems.filter((problem) => problem.patientId === patient.id);
  const patientMedications = medications.filter(
    (medication) => medication.patientId === patient.id,
  );
  const patientNotes = notes.filter((note) => note.patientId === patient.id);

  return (
    <article className="patient-chart" aria-label={`Chart for ${patient.name}`}>
      <header>
        <h2>{patient.name}</h2>
        <p>Synthetic chart</p>
      </header>

      <section aria-labelledby="demographics-heading">
        <h3 id="demographics-heading">Demographics</h3>
        <dl>
          <dt>Date of birth</dt>
          <dd>{patient.dateOfBirth}</dd>
          <dt>Sex</dt>
          <dd>{patient.sex}</dd>
          <dt>Pronouns</dt>
          <dd>{patient.pronouns}</dd>
          <dt>Phone</dt>
          <dd>{patient.phone}</dd>
          <dt>Email</dt>
          <dd>{patient.email}</dd>
          <dt>Address</dt>
          <dd>{patient.address}</dd>
        </dl>
      </section>

      <section aria-labelledby="problems-heading">
        <h3 id="problems-heading">Problems</h3>
        {patientProblems.length > 0 ? (
          <ul>
            {patientProblems.map((problem) => (
              <li key={problem.id}>
                <strong>{problem.description}</strong> — {problem.status}
                {problem.onsetDate ? ` (onset ${problem.onsetDate})` : ''}
              </li>
            ))}
          </ul>
        ) : (
          <p>No problems recorded.</p>
        )}
      </section>

      <section aria-labelledby="medications-heading">
        <h3 id="medications-heading">Medications</h3>
        {patientMedications.length > 0 ? (
          <ul>
            {patientMedications.map((medication) => (
              <li key={medication.id}>
                <strong>{medication.name}</strong> — {medication.dose},{' '}
                {medication.frequency} ({medication.status})
              </li>
            ))}
          </ul>
        ) : (
          <p>No medications recorded.</p>
        )}
      </section>

      <section aria-labelledby="notes-heading">
        <h3 id="notes-heading">Notes timeline</h3>
        {patientNotes.length > 0 ? (
          <ol>
            {patientNotes.map((note) => (
              <li key={note.id}>
                <article>
                  <h4>
                    {note.template} note — {note.status === 'signed' ? 'Signed' : 'Unsigned'}
                  </h4>
                  <p>
                    {note.author} · <time dateTime={note.createdAt}>{note.createdAt}</time>
                  </p>
                  <p>{note.content}</p>
                </article>
              </li>
            ))}
          </ol>
        ) : (
          <p>No notes recorded.</p>
        )}
      </section>
    </article>
  );
}
