import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Eye,
  FileText,
  Plus,
  Search,
  Stethoscope,
  User
} from 'lucide-react';
import { api } from '../../services/api';
import ModalDialog from '../../components/ModalDialog';
import ResponsiveTable from '../../components/ResponsiveTable';
import { formatReadableDate, todayISO } from '../../utils/time';

export default function LeavesPage() {
  const [leaves, setLeaves] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [search, setSearch] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [doctorId, setDoctorId] = useState('');
  const [fromDate, setFromDate] = useState(todayISO());
  const [toDate, setToDate] = useState(todayISO());
  const [reason, setReason] = useState('');

  const [detailLeave, setDetailLeave] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadData = async () => {
    try {
      const [leaveRes, docRes] = await Promise.all([api.listLeaves(), api.listDoctors()]);
      setLeaves(leaveRes.leaves || []);
      setDoctors((docRes.doctors || []).filter((d) => d.status === 'active'));
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openAddModal = () => {
    setError('');
    setFeedback('');
    setDoctorId('');
    setFromDate(todayISO());
    setToDate(todayISO());
    setReason('');
    setShowAddModal(true);
  };

  const handleAddLeave = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      const res = await api.applyLeave({
        doctor_id: Number(doctorId),
        from_date: fromDate,
        to_date: toDate,
        reason
      });
      setShowAddModal(false);
      setFeedback(res.message || 'Doctor leave added.');
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const getInitials = (name) =>
    String(name || '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase() || '?';

  const filteredLeaves = leaves.filter((l) =>
    `${l.user_name || ''} ${l.specialization || ''} ${l.reason || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const columns = [
    {
      key: 'user_name',
      label: 'Doctor',
      icon: User,
      render: (r) => (
        <span className="table-user-cell">
          <span className="avatar-circle" style={{ inlineSize: '30px', blockSize: '30px', fontSize: '0.74rem' }} aria-hidden="true">
            {getInitials(r.user_name)}
          </span>
          <span>{r.user_name}</span>
        </span>
      )
    },
    { key: 'specialization', label: 'Specialization', icon: Stethoscope, render: (r) => r.specialization || '—' },
    { key: 'from_date', label: 'From', icon: Calendar, render: (r) => formatReadableDate(r.from_date) },
    { key: 'to_date', label: 'To', icon: Calendar, render: (r) => formatReadableDate(r.to_date) },
    { key: 'reason', label: 'Reason', icon: FileText },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <button
          type="button"
          className="icon-action-btn view"
          aria-label={`View leave detail for ${r.user_name}`}
          title="Leave Detail"
          onClick={() => setDetailLeave(r)}
        >
          <Eye size={16} aria-hidden="true" />
        </button>
      )
    }
  ];

  return (
    <>
      {error && (
        <div className="alert alert-error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div className="alert alert-success" role="status">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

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
                aria-label="Search doctor leaves"
                placeholder="Search doctor or reason..."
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

          <button type="button" className="btn btn-primary" onClick={openAddModal}>
            <Plus size={16} aria-hidden="true" />
            <span>Add Leave</span>
          </button>
        </div>

        <ResponsiveTable
          caption="Doctor Leave Details"
          hideCaption
          columns={columns}
          rows={filteredLeaves}
          paginated
          defaultPageSize={10}
          emptyMessage="No doctor leaves added."
        />
      </div>

      {/* Add Doctor Leave Modal */}
      <ModalDialog open={showAddModal} title="Add Doctor Leave" onClose={() => setShowAddModal(false)}>
        <form onSubmit={handleAddLeave} className="form-stack">
          <div className="field">
            <label htmlFor="leave-doctor">
              Doctor <span aria-hidden="true">*</span>
            </label>
            <select
              id="leave-doctor"
              required
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
            >
              <option value="">-- Select Doctor --</option>
              {doctors.map((d) => (
                <option key={d.doctor_id} value={d.doctor_id}>
                  {d.name} ({d.specialization || 'General'})
                </option>
              ))}
            </select>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="leave-from-date">
                From Date <span aria-hidden="true">*</span>
              </label>
              <input
                id="leave-from-date"
                type="date"
                required
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="leave-to-date">
                To Date <span aria-hidden="true">*</span>
              </label>
              <input
                id="leave-to-date"
                type="date"
                required
                min={fromDate}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="leave-reason">
              Reason <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="leave-reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Leave reason"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : 'Submit'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Leave Detail Modal */}
      <ModalDialog
        open={Boolean(detailLeave)}
        title="Leave Detail"
        onClose={() => setDetailLeave(null)}
      >
        {detailLeave && (
          <div className="form-stack">
            <div className="detail-grid-2">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Doctor</div>
                <strong>{detailLeave.user_name}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Specialization</div>
                <strong>{detailLeave.specialization || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>From Date</div>
                <strong>{formatReadableDate(detailLeave.from_date)}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>To Date</div>
                <strong>{formatReadableDate(detailLeave.to_date)}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Phone</div>
                <span>{detailLeave.user_phone || '—'}</span>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Added By</div>
                <span>{detailLeave.added_by_name || detailLeave.user_name}</span>
              </div>
            </div>

            <div style={{ fontSize: '0.86rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBlockEnd: '0.2rem' }}>
                Reason
              </div>
              <div>{detailLeave.reason}</div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDetailLeave(null)}>
                Close
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </>
  );
}
