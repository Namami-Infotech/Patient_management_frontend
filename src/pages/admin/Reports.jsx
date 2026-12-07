import { useEffect, useState } from 'react';
import { api } from '../../services/api';
import ResponsiveTable from '../../components/ResponsiveTable';
import StatusBadge from '../../components/StatusBadge';
import { addDaysISO, formatTime12h, todayISO } from '../../utils/time';

export default function ReportsPage() {
  const [fromDate, setFromDate] = useState(addDaysISO(todayISO(), -7));
  const [toDate, setToDate] = useState(addDaysISO(todayISO(), 14));
  const [doctorId, setDoctorId] = useState('');
  const [doctors, setDoctors] = useState([]);
  const [report, setReport] = useState({ summary: [], sessions: [] });

  const loadReport = async () => {
    const params = { from_date: fromDate, to_date: toDate };
    if (doctorId) params.doctor_id = doctorId;
    const [rRes, dRes] = await Promise.all([api.getAttendanceReport(params), api.listDoctors()]);
    setReport(rRes);
    setDoctors(dRes.doctors || []);
  };

  useEffect(() => {
    loadReport();
  }, [fromDate, toDate, doctorId]);

  const countFor = (st) => report.summary.find((s) => s.status === st)?.count || 0;

  const columns = [
    { key: 'session_date', label: 'Date' },
    { key: 'time', label: 'Time (45m)', render: (r) => `${formatTime12h(r.start_time)} – ${formatTime12h(r.end_time)}` },
    { key: 'doctor_name', label: 'Doctor' },
    { key: 'patient_name', label: 'Patient', render: (r) => `${r.patient_name} (${r.patient_code})` },
    { key: 'therapy_name', label: 'Therapy' },
    { key: 'status', label: 'Attendance / Status', render: (r) => <StatusBadge status={r.status} /> }
  ];

  return (
    <>
      <div className="toolbar">
        <div>
          <h2 style={{ fontSize: '1.35rem' }}>Attendance &amp; Reports</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            Track completed, scheduled, rescheduled, absent, and cancelled therapy sessions.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="date"
            aria-label="From date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            style={{ minBlockSize: '40px', padding: '0.35rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border-input)' }}
          />
          <input
            type="date"
            aria-label="To date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            style={{ minBlockSize: '40px', padding: '0.35rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border-input)' }}
          />
          <select
            aria-label="Filter by doctor"
            value={doctorId}
            onChange={(e) => setDoctorId(e.target.value)}
            style={{ minBlockSize: '40px', padding: '0.35rem 0.6rem', borderRadius: '8px', border: '1px solid var(--border-input)' }}
          >
            <option value="">All Doctors</option>
            {doctors.map((d) => (
              <option key={d.doctor_id} value={d.doctor_id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <section className="kpi-grid" aria-label="Attendance summary">
        {['scheduled', 'completed', 'rescheduled', 'absent', 'cancelled'].map((st) => (
          <article key={st} className="card">
            <div className="kpi-label" style={{ textTransform: 'capitalize' }}>
              {st}
            </div>
            <div className="kpi-value">{countFor(st)}</div>
          </article>
        ))}
      </section>

      <div className="card">
        <ResponsiveTable caption="Session Attendance History" columns={columns} rows={report.sessions || []} />
      </div>
    </>
  );
}
