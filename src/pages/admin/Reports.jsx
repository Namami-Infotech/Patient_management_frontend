import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { api } from '../../services/api';
import ResponsiveTable from '../../components/ResponsiveTable';
import { RecordingPlayButton, SessionAudioBanner } from '../../components/SessionAudioPlayer';
import StatusBadge from '../../components/StatusBadge';
import {
  addDaysISO,
  formatBookedDateTime,
  formatReadableDate,
  formatTime12h,
  todayISO
} from '../../utils/time';
import {
  getRowRecording,
  getSessionAppointmentId,
  hasExplicitPositiveAnswerFlag,
  probeAnswersAvailability
} from '../../utils/sessionAnswers';

const DEFAULT_FROM_OFFSET = -30;
const DEFAULT_TO_OFFSET = 30;

export default function ReportsPage() {
  const navigate = useNavigate();
  const defaultFrom = addDaysISO(todayISO(), DEFAULT_FROM_OFFSET);
  const defaultTo = addDaysISO(todayISO(), DEFAULT_TO_OFFSET);

  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(defaultTo);
  const [doctorId, setDoctorId] = useState('all');
  const [patientId, setPatientId] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [answersAvailability, setAnswersAvailability] = useState({});
  const [activeAudio, setActiveAudio] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.listDoctors(), api.listPatients()])
      .then(([dRes, pRes]) => {
        if (!active) return;
        setDoctors(dRes.doctors || []);
        setPatients(pRes.patients || []);
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load filters.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    const params = {};
    if (fromDate) params.from_date = fromDate;
    if (toDate) params.to_date = toDate;
    if (doctorId !== 'all') params.doctor_id = doctorId;

    api
      .getAttendanceReport(params)
      .then((res) => {
        if (!active) return;
        const list = res.sessions || [];
        setSessions(list);
        probeAnswersAvailability(list, api.getSessionAnswers).then((nextMap) => {
          if (active && Object.keys(nextMap).length > 0) {
            setAnswersAvailability((prev) => ({ ...prev, ...nextMap }));
          }
        });
      })
      .catch((err) => {
        if (active) setError(err.message || 'Failed to load report.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fromDate, toDate, doctorId]);

  const selectedDoctor = doctors.find((d) => String(d.doctor_id) === String(doctorId));
  const selectedPatient = patients.find((p) => String(p.patient_id) === String(patientId));

  const q = search.trim().toLowerCase();
  const visibleRows = sessions
    .filter((r) => {
      const rowDate = String(r.session_date || r.appointment_date || '').slice(0, 10);
      if (fromDate && rowDate && rowDate < fromDate) return false;
      if (toDate && rowDate && rowDate > toDate) return false;

      if (doctorId !== 'all') {
        const matchesDocId = r.doctor_id !== undefined && String(r.doctor_id) === String(doctorId);
        const matchesDocName = selectedDoctor && r.doctor_name === selectedDoctor.name;
        if (!matchesDocId && !matchesDocName) return false;
      }

      if (patientId !== 'all') {
        const matchesPatId = r.patient_id !== undefined && String(r.patient_id) === String(patientId);
        const matchesPatCode = selectedPatient && r.patient_code === selectedPatient.patient_code;
        if (!matchesPatId && !matchesPatCode) return false;
      }

      if (statusFilter !== 'all' && r.status !== statusFilter) return false;

      if (q) {
        const hay = `${r.doctor_name || ''} ${r.patient_name || ''} ${r.patient_code || ''} ${
          r.therapy_name || r.session_type_name || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const da = `${String(a.session_date || a.appointment_date || '').slice(0, 10)}_${a.start_time || ''}`;
      const db = `${String(b.session_date || b.appointment_date || '').slice(0, 10)}_${b.start_time || ''}`;
      return db.localeCompare(da);
    });

  const canRowView = (r) => {
    const apptId = getSessionAppointmentId(r);
    return (
      Boolean(apptId) &&
      (r.status === 'completed' || r.status === 'visited') &&
      (hasExplicitPositiveAnswerFlag(r) || Boolean(answersAvailability[apptId]?.hasAns))
    );
  };

  const hasActiveFilters =
    Boolean(q) ||
    doctorId !== 'all' ||
    patientId !== 'all' ||
    statusFilter !== 'all' ||
    fromDate !== defaultFrom ||
    toDate !== defaultTo;

  const resetFilters = () => {
    setSearch('');
    setDoctorId('all');
    setPatientId('all');
    setStatusFilter('all');
    setFromDate(defaultFrom);
    setToDate(defaultTo);
  };

  const columns = [
    {
      key: 'session_date',
      label: 'Date',
      sortValue: (r) => `${String(r.session_date || r.appointment_date || '').slice(0, 10)}_${r.start_time || ''}`,
      render: (r) => formatReadableDate(r.session_date || r.appointment_date)
    },
    {
      key: 'time',
      label: 'Slot (45m)',
      sortValue: (r) => String(r.start_time || ''),
      render: (r) => `${formatTime12h(r.start_time)} – ${formatTime12h(r.end_time)}`
    },
    {
      key: 'doctor_name',
      label: 'Doctor',
      sortValue: (r) => String(r.doctor_name || '').toLowerCase(),
      render: (r) => r.doctor_name || '—'
    },
    {
      key: 'patient_name',
      label: 'Patient',
      sortValue: (r) => String(r.patient_name || '').toLowerCase(),
      render: (r) => (r.patient_code ? `${r.patient_name} (${r.patient_code})` : r.patient_name || '—')
    },
    {
      key: 'therapy_name',
      label: 'Therapy',
      sortValue: (r) => String(r.therapy_name || r.session_type_name || '').toLowerCase(),
      render: (r) => r.therapy_name || r.session_type_name || '—'
    },
    {
      key: 'booked_at',
      label: 'Booked On',
      sortValue: (r) => new Date(r.booked_at || r.created_at || 0).getTime() || 0,
      render: (r) =>
        r.booked_at || r.created_at ? formatBookedDateTime(r.booked_at || r.created_at) : '—'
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
    },
    {
      key: 'view',
      label: 'Actions',
      render: (r) => {
        const apptId = getSessionAppointmentId(r);
        return canRowView(r) ? (
          <button
            type="button"
            className="icon-action-btn view"
            aria-label={`View submitted answers and recording for ${r.patient_name}`}
            title="View submitted answers & recording"
            onClick={() =>
              navigate(`/admin/reports/${apptId}`, {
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

      <div className="card admin-fill-card">
        <div className="toolbar" style={{ marginBlockEnd: '0.9rem' }}>
          <div className="toolbar-filters schedule-toolbar-filters">
            <div className="schedule-search-row">
              <search style={{ flex: '1 1 200px', maxInlineSize: '260px' }}>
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
                    aria-label="Search doctor, patient, or therapy"
                    placeholder="Search doctor, patient, therapy..."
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
            </div>

            <div className={`schedule-extra-filters${mobileFiltersOpen ? ' open' : ''}`}>
              <select
                aria-label="Filter by doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                style={{
                  minBlockSize: '38px',
                  padding: '0.25rem 0.65rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-surface)',
                  fontSize: '0.84rem'
                }}
              >
                <option value="all">All Doctors</option>
                {doctors.map((d) => (
                  <option key={d.doctor_id} value={String(d.doctor_id)}>
                    {d.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by patient"
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                style={{
                  minBlockSize: '38px',
                  padding: '0.25rem 0.65rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-surface)',
                  fontSize: '0.84rem'
                }}
              >
                <option value="all">All Patients</option>
                {patients.map((p) => (
                  <option key={p.patient_id} value={String(p.patient_id)}>
                    {p.name} ({p.patient_code})
                  </option>
                ))}
              </select>

              <input
                type="date"
                aria-label="From date"
                title="From date"
                value={fromDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setFromDate(val);
                  if (val && toDate && val > toDate) {
                    setToDate(val);
                  }
                }}
                style={{
                  minBlockSize: '38px',
                  padding: '0.25rem 0.65rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-surface)',
                  fontSize: '0.84rem'
                }}
              />

              <input
                type="date"
                aria-label="To date"
                title="To date"
                value={toDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setToDate(val);
                  if (val && fromDate && val < fromDate) {
                    setFromDate(val);
                  }
                }}
                style={{
                  minBlockSize: '38px',
                  padding: '0.25rem 0.65rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-surface)',
                  fontSize: '0.84rem'
                }}
              />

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
                <option value="rescheduled">Rescheduled</option>
                <option value="cancelled">Cancelled</option>
              </select>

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

        <SessionAudioBanner activeAudio={activeAudio} onClose={() => setActiveAudio(null)} />

        <ResponsiveTable
          caption="All Doctors Session Report"
          hideCaption
          columns={columns}
          rows={visibleRows}
          paginated
          defaultPageSize={10}
          emptyMessage={loading ? 'Loading report...' : 'No sessions found for the selected filters.'}
        />
      </div>
    </>
  );
}
