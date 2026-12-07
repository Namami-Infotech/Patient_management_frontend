import { useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Eye,
  GraduationCap,
  Phone,
  Search,
  Stethoscope,
  User
} from 'lucide-react';
import { api } from '../../services/api';
import ModalDialog from '../../components/ModalDialog';
import ResponsiveTable from '../../components/ResponsiveTable';
import StatusBadge from '../../components/StatusBadge';
import { formatReadableDate } from '../../utils/time';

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

export default function PatientDoctorPage() {
  const [assignments, setAssignments] = useState([]);
  const [search, setSearch] = useState('');
  const [viewingDoctor, setViewingDoctor] = useState(null);

  useEffect(() => {
    api.getPatientOverview().then((res) => setAssignments(res.assignments || [])).catch(() => {});
  }, []);

  const filtered = assignments.filter((a) =>
    `${a.doctor_name} ${a.specialization || ''} ${a.therapy_name || ''} ${a.doctor_phone || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const columns = [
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
    { key: 'specialization', label: 'Specialization', icon: Stethoscope, render: (r) => r.specialization || '—' },
    { key: 'therapy_name', label: 'Sessions', icon: Calendar },
    { key: 'qualification', label: 'Qualification', icon: GraduationCap, render: (r) => r.qualification || '—' },
    { key: 'experience_years', label: 'Exp', icon: Clock, render: (r) => `${r.experience_years || 0} yrs` },
    { key: 'doctor_phone', label: 'Phone', icon: Phone, render: (r) => r.doctor_phone || '—' },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <button
          type="button"
          className="icon-action-btn view"
          aria-label={`View ${r.doctor_name}`}
          title="View doctor"
          onClick={() => setViewingDoctor(r)}
        >
          <Eye size={16} aria-hidden="true" />
        </button>
      )
    }
  ];

  return (
    <>
      <div className="card admin-fill-card">
        <div className="toolbar" style={{ marginBlockEnd: '0.9rem' }}>
          <search style={{ flex: '1 1 240px', maxInlineSize: '340px' }}>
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
                aria-label="Search my doctors"
                placeholder="Search doctor or therapy..."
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
        </div>

        <ResponsiveTable
          caption="My Doctors"
          hideCaption
          columns={columns}
          rows={filtered}
          paginated
          defaultPageSize={10}
          emptyMessage="No doctors linked to your booked sessions yet."
        />
      </div>

      <ModalDialog
        open={Boolean(viewingDoctor)}
        title={viewingDoctor ? `${viewingDoctor.doctor_name} — Profile` : 'Doctor Profile'}
        onClose={() => setViewingDoctor(null)}
      >
        {viewingDoctor && (
          <div className="form-stack">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span className="avatar-circle" aria-hidden="true">
                  {getInitials(viewingDoctor.doctor_name)}
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1rem' }}>{viewingDoctor.doctor_name}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {viewingDoctor.qualification || 'Specialist'} · {viewingDoctor.experience_years || 0} yrs exp
                  </div>
                </div>
              </div>
              <StatusBadge status={viewingDoctor.status} />
            </div>

            <div className="detail-grid-2">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Specialization</div>
                <strong>{viewingDoctor.specialization || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Therapy Sessions</div>
                <strong>{viewingDoctor.therapy_name || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Phone</div>
                <strong>{viewingDoctor.doctor_phone || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Started</div>
                <strong>{formatReadableDate(viewingDoctor.start_date)}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewingDoctor(null)}>
                Close
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </>
  );
}
