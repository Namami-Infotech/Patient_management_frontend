import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Plus,
  Search
} from 'lucide-react';
import { api } from '../../services/api';
import ModalDialog from '../../components/ModalDialog';
import ResponsiveTable from '../../components/ResponsiveTable';
import { formatBookedDateTime, formatReadableDate, todayISO } from '../../utils/time';

export default function DoctorLeavePage() {
  const [leaves, setLeaves] = useState([]);
  const [search, setSearch] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [fromDate, setFromDate] = useState(todayISO());
  const [toDate, setToDate] = useState(todayISO());
  const [reason, setReason] = useState('');

  const [detailLeave, setDetailLeave] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');

  const loadLeaves = async () => {
    try {
      const res = await api.listLeaves();
      setLeaves(res.leaves || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadLeaves();
  }, []);

  const openAddModal = () => {
    const today = todayISO();
    setModalError('');
    setFromDate(today);
    setToDate(today);
    setReason('');
    setShowAddModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setModalError('');
    setFeedback('');
    setSubmitting(true);
    try {
      const res = await api.applyLeave({ from_date: fromDate, to_date: toDate, reason: reason.trim() });
      setShowAddModal(false);
      setFeedback(res.message || 'Doctor leave added.');
      await loadLeaves();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredLeaves = leaves.filter((l) =>
    `${l.from_date || ''} ${l.to_date || ''} ${l.reason || ''}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const columns = [
    { key: 'from_date', label: 'From', icon: Calendar, render: (r) => formatReadableDate(r.from_date) },
    { key: 'to_date', label: 'To', icon: Calendar, render: (r) => formatReadableDate(r.to_date) },
    { key: 'reason', label: 'Reason', icon: FileText },
    {
      key: 'created_at',
      label: 'Applied On',
      icon: Clock,
      render: (r) => formatBookedDateTime(r.created_at)
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <button
          type="button"
          className="icon-action-btn view"
          aria-label="View leave details"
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
                aria-label="Search leaves"
                placeholder="Search by date or reason..."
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
            <span>Apply Leave</span>
          </button>
        </div>

        <ResponsiveTable
          caption="Leave Details"
          hideCaption
          columns={columns}
          rows={filteredLeaves}
          paginated
          defaultPageSize={10}
          emptyMessage="No leaves applied yet."
        />
      </div>

      {/* Apply Leave Popup Modal */}
      <ModalDialog open={showAddModal} title="Apply Leave" onClose={() => !submitting && setShowAddModal(false)}>
        <form onSubmit={handleSubmit} className="form-stack">
          {modalError && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{modalError}</span>
            </div>
          )}

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="doc-leave-from">
                From Date <span aria-hidden="true">*</span>
              </label>
              <input
                id="doc-leave-from"
                type="date"
                required
                value={fromDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setFromDate(val);
                  if (val && toDate < val) setToDate(val);
                }}
              />
            </div>

            <div className="field">
              <label htmlFor="doc-leave-to">
                To Date <span aria-hidden="true">*</span>
              </label>
              <input
                id="doc-leave-to"
                type="date"
                required
                min={fromDate}
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="doc-leave-reason">
              Reason <span aria-hidden="true">*</span>
            </label>
            <textarea
              id="doc-leave-reason"
              rows={3}
              required
              placeholder="Enter leave reason..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={submitting}
              onClick={() => setShowAddModal(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Applying...' : 'Submit'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Leave Detail Modal */}
      <ModalDialog open={Boolean(detailLeave)} title="Leave Detail" onClose={() => setDetailLeave(null)}>
        {detailLeave && (
          <div className="form-stack">
            <div className="detail-grid-2">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>From Date</div>
                <strong>{formatReadableDate(detailLeave.from_date)}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>To Date</div>
                <strong>{formatReadableDate(detailLeave.to_date)}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Applied On</div>
                <strong>{formatBookedDateTime(detailLeave.created_at)}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Added By</div>
                <span>{detailLeave.added_by_name || detailLeave.user_name}</span>
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBlockEnd: '0.2rem' }}>Reason</div>
              <div
                style={{
                  padding: '0.75rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.88rem'
                }}
              >
                {detailLeave.reason}
              </div>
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
