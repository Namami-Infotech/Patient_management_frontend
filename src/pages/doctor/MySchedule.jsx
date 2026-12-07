import { useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { api } from '../../services/api';
import ResponsiveTable from '../../components/ResponsiveTable';
import StatusBadge from '../../components/StatusBadge';
import { formatBookedDateTime, formatReadableDate, formatTime12h } from '../../utils/time';

export default function DoctorSchedulePage() {
  const [sessions, setSessions] = useState([]);
  const [updatingId, setUpdatingId] = useState(null);

  const load = () => {
    api.getDoctorOverview().then((res) => setSessions(res.sessions || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, []);

  const markAttendance = async (id, status) => {
    setUpdatingId(id);
    try {
      await api.markDoctorAttendance(id, status);
      load();
    } finally {
      setUpdatingId(null);
    }
  };

  const columns = [
    { key: 'session_date', label: 'Date', render: (r) => formatReadableDate(r.session_date) },
    {
      key: 'time',
      label: 'Slot (45m)',
      render: (r) => `${formatTime12h(r.start_time)} – ${formatTime12h(r.end_time)}`
    },
    { key: 'patient_name', label: 'Patient', render: (r) => `${r.patient_name} (${r.patient_code})` },
    { key: 'therapy_name', label: 'Therapy' },
    {
      key: 'booked_at',
      label: 'Booked On',
      render: (r) => formatBookedDateTime(r.booked_at || r.created_at)
    },
    {
      key: 'status',
      label: 'Status',
      render: (r) =>
        r.status === 'completed' ? (
          <span className="badge badge-completed">
            <CheckCircle2 size={13} aria-hidden="true" />
            <span>Visited</span>
          </span>
        ) : (
          <StatusBadge status={r.status} />
        )
    },
    {
      key: 'actions',
      label: 'Attendance',
      render: (r) =>
        r.status === 'scheduled' ? (
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button
              type="button"
              className="btn btn-sm"
              disabled={updatingId === r.id}
              onClick={() => markAttendance(r.id, 'completed')}
              style={{
                background: '#e9f7ef',
                borderColor: '#bbf7d0',
                color: '#15803d',
                minBlockSize: '32px',
                padding: '0.25rem 0.65rem'
              }}
            >
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>Visited</span>
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={updatingId === r.id}
              onClick={() => markAttendance(r.id, 'absent')}
              style={{ minBlockSize: '32px', padding: '0.25rem 0.65rem' }}
            >
              <ShieldAlert size={14} aria-hidden="true" />
              <span>Absent</span>
            </button>
          </div>
        ) : (
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Recorded</span>
        )
    }
  ];

  return (
    <div className="card admin-fill-card">
      <ResponsiveTable
        caption="Doctor Daily Therapy Schedule"
        hideCaption
        columns={columns}
        rows={sessions}
        paginated
        defaultPageSize={10}
        emptyMessage="No sessions scheduled."
      />
    </div>
  );
}
