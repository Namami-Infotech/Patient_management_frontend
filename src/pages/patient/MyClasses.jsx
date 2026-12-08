import { useEffect, useState } from 'react';
import { Calendar, ClipboardList, Clock, FileText, Search, User } from 'lucide-react';
import { api } from '../../services/api';
import ResponsiveTable from '../../components/ResponsiveTable';
import StatusBadge from '../../components/StatusBadge';
import { formatBookedDateTime, formatReadableDate, formatTime12h } from '../../utils/time';

function getInitials(name) {
  return (
    String(name || '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase() || '?'
  );
}

export default function PatientClassesPage() {
  const [sessions, setSessions] = useState([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    api
      .getPatientOverview({ search: debouncedSearch, status: statusFilter })
      .then((res) => {
        if (active) setSessions(res.sessions || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [debouncedSearch, statusFilter]);

  const columns = [
    { key: 'session_date', label: 'Date', icon: Calendar, render: (r) => formatReadableDate(r.session_date) },
    {
      key: 'time',
      label: 'Time (45m)',
      icon: Clock,
      render: (r) => `${formatTime12h(r.start_time)} – ${formatTime12h(r.end_time)}`
    },
    {
      key: 'doctor_name',
      label: 'Doctor',
      icon: User,
      render: (r) => (
        <span className="table-user-cell">
          <span className="avatar-circle" style={{ inlineSize: '30px', blockSize: '30px', fontSize: '0.74rem' }} aria-hidden="true">
            {getInitials(r.doctor_name)}
          </span>
          <span>{r.doctor_name}</span>
        </span>
      )
    },
    { key: 'therapy_name', label: 'Session', icon: ClipboardList },
    {
      key: 'booked_at',
      label: 'Booked On',
      icon: Clock,
      render: (r) => formatBookedDateTime(r.booked_at || r.created_at)
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'notes', label: 'Notes', icon: FileText, render: (r) => r.notes || '—' }
  ];

  return (
    <div className="card admin-fill-card">
      <div className="toolbar" style={{ marginBlockEnd: '0.9rem' }}>
        <div className="toolbar-filters">
          <search style={{ flex: '1 1 220px', maxInlineSize: '340px' }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  insetInlineStart: '0.75rem',
                  insetBlockStart: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)'
                }}
              />
              <input
                type="search"
                aria-label="Search classes"
                placeholder="Search doctor or session..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                  inlineSize: '100%',
                  minBlockSize: '38px',
                  paddingInline: '2.2rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)'
                }}
              />
            </div>
          </search>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              minBlockSize: '38px',
              padding: '0.25rem 0.65rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-surface)',
              fontSize: '0.84rem'
            }}
          >
            <option value="all">All Status</option>
            <option value="scheduled">Scheduled</option>
            <option value="completed">Completed</option>
            <option value="absent">Absent</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      <ResponsiveTable
        caption="My Therapy Classes"
        hideCaption
        columns={columns}
        rows={sessions}
        paginated
        defaultPageSize={10}
        emptyMessage="No therapy sessions found."
      />
    </div>
  );
}
