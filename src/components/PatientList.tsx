import type { Patient } from './types';

interface PatientListProps {
  patients: Patient[];
  selectedPatientId?: string;
  onSelectPatient?: (patientId: string) => void;
}

export function PatientList({
  patients,
  selectedPatientId,
  onSelectPatient,
}: PatientListProps) {
  return (
    <section className="patient-list" aria-label="Synthetic patients">
      <h2>Patients</h2>
      <p>Synthetic patients</p>
      <ul>
        {patients.map((patient) => (
          <li key={patient.id}>
            <button
              type="button"
              aria-current={patient.id === selectedPatientId ? 'page' : undefined}
              onClick={() => onSelectPatient?.(patient.id)}
            >
              <span>{patient.name}</span>
              <span>{patient.dateOfBirth}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
