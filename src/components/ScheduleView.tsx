import type { Appointment, Clinician, Patient } from './types';

interface ScheduleViewProps {
  startDate: string;
  appointments: Appointment[];
  patients: Patient[];
  clinicians: Clinician[];
}

function formatDay(date: Date) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function ScheduleView({
  startDate,
  appointments,
  patients,
  clinicians,
}: ScheduleViewProps) {
  const start = new Date(`${startDate}T00:00:00.000Z`);
  const days = Array.from({ length: 14 }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return date;
  });
  const endDate = days[13].toISOString().slice(0, 10);

  return (
    <section className="schedule-view" aria-labelledby="schedule-heading">
      <h2 id="schedule-heading">Two-week schedule</h2>
      <p>
        Synthetic schedule: {startDate} through {endDate}
      </p>
      <ol className="schedule-days" aria-label="Fourteen schedule days">
        {days.map((date) => {
          const dateKey = date.toISOString().slice(0, 10);
          const dayAppointments = appointments
            .filter((appointment) => appointment.start.slice(0, 10) === dateKey)
            .sort((a, b) => a.start.localeCompare(b.start));

          return (
            <li className="schedule-day" key={dateKey}>
              <h3>
                <time dateTime={dateKey}>{formatDay(date)}</time>
              </h3>
              {dayAppointments.length > 0 ? (
                <ul className="appointment-list">
                  {dayAppointments.map((appointment) => {
                    const patient = patients.find(
                      (candidate) => candidate.id === appointment.patientId,
                    );
                    const clinician = clinicians.find(
                      (candidate) => candidate.id === appointment.clinicianId,
                    );

                    return (
                      <li key={appointment.id}>
                        <time dateTime={appointment.start}>{appointment.start}</time>
                        <strong>{patient?.name ?? 'Unknown patient'}</strong>
                        <span>{clinician?.name ?? 'Unknown clinician'}</span>
                        <span>{appointment.kind}</span>
                        <span>{appointment.durationMinutes} min</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p>No appointments</p>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
