import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ChevronDown, ChevronUp, Eye, Search, ShieldAlert, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../../services/api';
import ResponsiveTable from '../../components/ResponsiveTable';
import { RecordingPlayButton, SessionAudioBanner } from '../../components/SessionAudioPlayer';
import StatusBadge from '../../components/StatusBadge';
import { formatBookedDateTime, formatReadableDate, formatTime12h, todayISO } from '../../utils/time';
import {
  getRowRecording,
  getSessionAppointmentId,
  hasExplicitPositiveAnswerFlag,
  probeAnswersAvailability
} from '../../utils/sessionAnswers';

export default function DoctorSchedulePage({ opdOnly = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [sessions, setSessions] = useState([]);
  const [answersAvailability, setAnswersAvailability] = useState({});
  const [activeAudio, setActiveAudio] = useState(null);
  const [justVisitedIds, setJustVisitedIds] = useState([]);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState(location.state?.feedback || '');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [therapyFilter, setTherapyFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const load = () => {
    api
      .getDoctorOverview()
      .then((res) => {
        const list = res.sessions || [];
        setSessions(list);

        if (!opdOnly) {
          probeAnswersAvailability(list, api.getSessionAnswers).then((nextMap) => {
            if (Object.keys(nextMap).length > 0) {
              setAnswersAvailability((prev) => ({ ...prev, ...nextMap }));
            }
          });
        }
      })
      .catch((err) => setError(err.message));
  };

  useEffect(() => {
    setJustVisitedIds([]);
    setActiveAudio(null);
    setSearch('');
    setStatusFilter('all');
    setTherapyFilter('all');
    setDateFilter('');
    setFeedback(location.state?.feedback || '');
    load();
  }, [opdOnly, location.state?.feedback]);

  const markAttendance = async (id, status) => {
    setError('');
    setUpdatingId(id);
    try {
      await api.markDoctorAttendance(id, status);
      if (opdOnly && status === 'completed') {
        setJustVisitedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
      }
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const today = todayISO();
  const baseRows = opdOnly
    ? sessions
        .filter(
          (r) =>
            String(r.session_date || '').slice(0, 10) === today &&
            (r.status === 'scheduled' || justVisitedIds.includes(r.id))
        )
        .sort((a, b) => String(a.start_time || '').localeCompare(String(b.start_time || '')))
    : sessions;

  const therapyOptions = Array.from(
    new Set(baseRows.map((r) => String(r.therapy_name || '').trim()).filter(Boolean))
  );

  const canRowView = (r) => {
    const apptId = getSessionAppointmentId(r);
    if (opdOnly) {
      return r.status === 'scheduled' || r.status === 'completed';
    }
    return (
      r.status === 'completed' &&
      (hasExplicitPositiveAnswerFlag(r) || Boolean(answersAvailability[apptId]?.hasAns))
    );
  };

  const q = search.trim().toLowerCase();
  const visibleRows = baseRows.filter((r) => {
    if (q) {
      const hay = `${r.patient_name || ''} ${r.patient_code || ''} ${r.therapy_name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (!opdOnly && statusFilter !== 'all' && r.status !== statusFilter) {
      return false;
    }
    if (therapyFilter !== 'all' && String(r.therapy_name || '').trim() !== therapyFilter) {
      return false;
    }
    if (!opdOnly && dateFilter && String(r.session_date || '').slice(0, 10) !== dateFilter) {
      return false;
    }
    return true;
  });

  const hasActiveFilters =
    Boolean(q) ||
    therapyFilter !== 'all' ||
    (!opdOnly && (statusFilter !== 'all' || Boolean(dateFilter)));

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('all');
    setTherapyFilter('all');
    setDateFilter('');
  };

  const columns = [
    {
      key: 'session_date',
      label: 'Date',
      sortValue: (r) => `${String(r.session_date || '').slice(0, 10)}_${r.start_time || ''}`,
      render: (r) => formatReadableDate(r.session_date)
    },
    {
      key: 'time',
      label: 'Slot (45m)',
      sortValue: (r) => String(r.start_time || ''),
      render: (r) => `${formatTime12h(r.start_time)} – ${formatTime12h(r.end_time)}`
    },
    {
      key: 'patient_name',
      label: 'Patient',
      sortValue: (r) => String(r.patient_name || '').toLowerCase(),
      render: (r) => `${r.patient_name} (${r.patient_code})`
    },
    {
      key: 'therapy_name',
      label: 'Therapy',
      sortValue: (r) => String(r.therapy_name || '').toLowerCase()
    },
    {
      key: 'booked_at',
      label: 'Booked On',
      sortValue: (r) => new Date(r.booked_at || r.created_at || 0).getTime() || 0,
      render: (r) => formatBookedDateTime(r.booked_at || r.created_at)
    },
    {
      key: 'status',
      label: 'Status',
      sortValue: (r) => String(r.status || ''),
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
    ...(!opdOnly
      ? [
          {
            key: 'actions',
            label: 'Attendance',
            sortValue: (r) => (r.status === 'scheduled' ? 0 : 1),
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
        ]
      : []),
    ...(!opdOnly
      ? [
          {
            key: 'recording',
            label: 'Recording',
            render: (r) => (
              <RecordingPlayButton
                row={r}
                recording={getRowRecording(r, answersAvailability)}
                activeAudio={activeAudio}
                onToggle={setActiveAudio}
              />
            )
          }
        ]
      : []),
    {
      key: 'view',
      label: 'Actions',
      render: (r) => {
        const apptId = getSessionAppointmentId(r);
        const canView = canRowView(r);

        return canView ? (
          <button
            type="button"
            className="icon-action-btn view"
            aria-label={
              opdOnly
                ? `View ${r.therapy_name} questions for ${r.patient_name}`
                : `View submitted answers for ${r.patient_name}`
            }
            title={opdOnly ? `View ${r.therapy_name} questions` : 'View submitted answers'}
            onClick={() =>
              navigate(`${opdOnly ? '/doctor/opd' : '/doctor/schedule'}/${apptId}`, {
                state: { session: r }
              })
            }
          >
            <Eye size={16} aria-hidden="true" />
          </button>
        ) : (
          <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>—</span>
        );
      }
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
          <div className="toolbar-filters schedule-toolbar-filters">
            <div className="schedule-search-row">
              <search style={{ flex: '1 1 220px', maxInlineSize: '320px' }}>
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
                    aria-label="Search patient or therapy"
                    placeholder="Search patient or therapy..."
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

              {(!opdOnly || therapyOptions.length > 0) && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm schedule-filter-toggle"
                  aria-expanded={mobileFiltersOpen}
                  onClick={() => setMobileFiltersOpen((v) => !v)}
                  style={{ minBlockSize: '38px', whiteSpace: 'nowrap' }}
                >
                  <SlidersHorizontal size={14} aria-hidden="true" />
                  <span>Filters</span>
                  {mobileFiltersOpen ? (
                    <ChevronUp size={15} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={15} aria-hidden="true" />
                  )}
                </button>
              )}
            </div>

            <div className={`schedule-extra-filters${mobileFiltersOpen ? ' open' : ''}`}>
              {!opdOnly && (
                <input
                  type="date"
                  aria-label="Filter by date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  style={{
                    minBlockSize: '38px',
                    padding: '0.25rem 0.65rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-surface)',
                    fontSize: '0.84rem'
                  }}
                />
              )}

              {therapyOptions.length > 0 && (
                <select
                  aria-label="Filter by therapy"
                  value={therapyFilter}
                  onChange={(e) => setTherapyFilter(e.target.value)}
                  style={{
                    minBlockSize: '38px',
                    padding: '0.25rem 0.65rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-surface)',
                    fontSize: '0.84rem'
                  }}
                >
                  <option value="all">All Therapies</option>
                  {therapyOptions.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              )}

              {!opdOnly && (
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
                  <option value="completed">Visited</option>
                  <option value="absent">Absent</option>
                </select>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={resetFilters}
                  style={{ minBlockSize: '38px' }}
                >
                  <X size={14} aria-hidden="true" />
                  <span>Clear</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {!opdOnly && (
          <SessionAudioBanner activeAudio={activeAudio} onClose={() => setActiveAudio(null)} />
        )}

        <ResponsiveTable
          caption={opdOnly ? "Today's Pending OPD Sessions" : 'Doctor Daily Therapy Schedule'}
          hideCaption
          columns={columns}
          rows={visibleRows}
          paginated
          defaultPageSize={10}
          emptyMessage={opdOnly ? 'No pending OPD sessions for today.' : 'No sessions scheduled.'}
        />
      </div>
    </>
  );
}
