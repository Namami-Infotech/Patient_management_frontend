import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  ShieldAlert,
  Users
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import ModalDialog from '../../components/ModalDialog';
import StatusBadge from '../../components/StatusBadge';
import {
  addDaysISO,
  formatBookedDateTime,
  formatReadableDate,
  formatTime12h,
  isPastSlot,
  timesOverlap,
  todayISO
} from '../../utils/time';

function getStandardSlots() {
  const list = [];
  for (let mins = 9 * 60; mins + 45 <= 18 * 60; mins += 45) {
    const sh = String(Math.floor(mins / 60)).padStart(2, '0');
    const sm = String(mins % 60).padStart(2, '0');
    const eh = String(Math.floor((mins + 45) / 60)).padStart(2, '0');
    const em = String((mins + 45) % 60).padStart(2, '0');
    list.push({ start_time: `${sh}:${sm}:00`, end_time: `${eh}:${em}:00` });
  }
  return list;
}

const CLINIC_SLOTS = getStandardSlots();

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

export default function DoctorDashboard() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [date, setDate] = useState(todayISO());
  const [selectedSession, setSelectedSession] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const today = todayISO();

  const loadOverview = useCallback(async () => {
    const res = await api.getDoctorOverview();
    setData(res);
    return res;
  }, []);

  useEffect(() => {
    loadOverview().catch((err) => setError(err.message));
  }, [loadOverview]);

  const allSessions = data?.sessions || [];
  const leaves = data?.leaves || [];
  const isOnLeave = leaves.some((l) => date >= l.from_date && date <= l.to_date);
  const dateSessions = allSessions.filter((s) => s.session_date === date);

  const visitedCount = dateSessions.filter((s) => s.status === 'completed').length;
  const scheduledCount = dateSessions.filter((s) => s.status === 'scheduled').length;

  const doctorName = data?.profile?.doctor_name || user?.name || 'Doctor';
  const doctorSpec = data?.profile?.specialization || 'Therapy Specialist';

  const handleMarkAttendance = async (session, status) => {
    setError('');
    setFeedback('');
    setUpdatingId(session.id);
    try {
      await api.markDoctorAttendance(session.id, status);
      const label = status === 'completed' ? 'Visited' : 'Absent';
      setFeedback(`${session.patient_name} (${formatTime12h(session.start_time)}) marked ${label}.`);
      if (selectedSession && selectedSession.id === session.id) {
        setSelectedSession({ ...selectedSession, status });
      }
      await loadOverview();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <>
      {error && (
        <div className="alert alert-error" role="alert" style={{ padding: '0.5rem 0.85rem' }}>
          <AlertCircle size={16} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {feedback && (
        <div className="alert alert-success" role="status" style={{ padding: '0.5rem 0.85rem' }}>
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {/* 3 Compact KPI Cards */}
      <section className="kpi-grid" aria-label="Doctor summary">
        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Assigned Patients</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {data?.patients?.length || 0}
            </div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', inlineSize: '36px', blockSize: '36px' }}>
            <Users size={18} aria-hidden="true" />
          </div>
        </article>

        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Sessions</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {dateSessions.length}
            </div>
            <div className="kpi-sub">{scheduledCount} pending</div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--mint-soft)', color: '#0f766e', inlineSize: '36px', blockSize: '36px' }}>
            <CalendarClock size={18} aria-hidden="true" />
          </div>
        </article>

        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Visited</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {visitedCount}
            </div>
            <div className="kpi-sub">Completed on date</div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)', inlineSize: '36px', blockSize: '36px' }}>
            <CalendarCheck size={18} aria-hidden="true" />
          </div>
        </article>
      </section>

      {/* Full-Width Calendar View with Visited / Absent controls */}
      <section className="card admin-fill-card" aria-label="Doctor schedule calendar">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            flexWrap: 'wrap',
            marginBlockEnd: '0.65rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div className="segmented-btn-group" role="group" aria-label="Date navigation">
              <button
                type="button"
                className={date === today ? 'active' : ''}
                onClick={() => setDate(today)}
              >
                Today
              </button>
              <button type="button" onClick={() => setDate((d) => addDaysISO(d, -1))}>
                Back
              </button>
              <button type="button" onClick={() => setDate((d) => addDaysISO(d, 1))}>
                Next
              </button>
            </div>

            <input
              aria-label="Select schedule date"
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              style={{
                minBlockSize: '36px',
                padding: '0.2rem 0.55rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                fontSize: '0.84rem',
                background: 'var(--bg-surface)'
              }}
            />
          </div>

          <div
            className="planner-legend"
            style={{ marginBlockStart: 0, paddingBlockStart: 0, borderBlockStart: 0, gap: '0.7rem', fontSize: '0.78rem' }}
          >
            <span className="planner-legend-item">
              <span className="legend-dot booked" aria-hidden="true" />
              <span>Scheduled</span>
            </span>
            <span className="planner-legend-item">
              <span className="legend-dot available" aria-hidden="true" />
              <span>Visited</span>
            </span>
            <span className="planner-legend-item">
              <span className="legend-dot conflict" aria-hidden="true" />
              <span>Absent</span>
            </span>
            {isOnLeave && (
              <span className="planner-legend-item">
                <span className="legend-dot leave" aria-hidden="true" />
                <span>On Leave</span>
              </span>
            )}
          </div>
        </div>

        <div className="planner-matrix-wrap" tabIndex={0} role="region" aria-label="Daily appointments grid">
          <table className="planner-matrix">
            <thead>
              <tr>
                <th scope="col" className="planner-time-col">
                  Time
                </th>
                <th scope="col">
                  <div className="doc-col-head">
                    <span
                      className="avatar-circle"
                      style={{ inlineSize: '30px', blockSize: '30px', fontSize: '0.74rem' }}
                      aria-hidden="true"
                    >
                      {getInitials(doctorName)}
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{doctorName}</div>
                      <div style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                        {doctorSpec}
                      </div>
                    </div>
                  </div>
                </th>
                <th scope="col" style={{ inlineSize: '210px', minInlineSize: '190px' }}>
                  Attendance
                </th>
              </tr>
            </thead>
            <tbody>
              {CLINIC_SLOTS.map((slot) => {
                const hit = dateSessions.find((s) =>
                  timesOverlap(slot.start_time, slot.end_time, s.start_time, s.end_time)
                );

                return (
                  <tr key={slot.start_time}>
                    <th scope="row" className="planner-time-col">
                      {formatTime12h(slot.start_time)} – {formatTime12h(slot.end_time)}
                    </th>

                    <td>
                      {isOnLeave && !hit ? (
                        <span className="planner-cell-btn leave">On Leave</span>
                      ) : !hit ? (
                        isPastSlot(date, slot.start_time) ? (
                          <span
                            className="planner-cell-btn empty"
                            title="This time slot has already passed"
                          >
                            Passed
                          </span>
                        ) : (
                          <span className="planner-cell-btn available">
                            <CheckCircle2 size={14} aria-hidden="true" style={{ marginInlineEnd: '0.3rem' }} />
                            <span>Available</span>
                          </span>
                        )
                      ) : (
                        <button
                          type="button"
                          className={`planner-cell-btn ${
                            hit.status === 'completed'
                              ? 'available'
                              : hit.status === 'absent'
                                ? 'conflict'
                                : 'booked'
                          }`}
                          style={{
                            flexDirection: 'column',
                            gap: '0.08rem',
                            padding: '0.28rem 0.6rem',
                            minBlockSize: '38px',
                            cursor: 'pointer'
                          }}
                          title="View appointment details"
                          onClick={() => setSelectedSession(hit)}
                        >
                          <span style={{ fontWeight: 700, fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                            {hit.patient_name}{' '}
                            <span style={{ fontWeight: 500, opacity: 0.85 }}>({hit.therapy_name})</span>
                          </span>
                          {(hit.booked_at || hit.created_at) && (
                            <span style={{ fontSize: '0.66rem', opacity: 0.82, whiteSpace: 'nowrap' }}>
                              {formatBookedDateTime(hit.booked_at || hit.created_at)}
                            </span>
                          )}
                        </button>
                      )}
                    </td>

                    <td>
                      {!hit ? (
                        <span style={{ display: 'block', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                          —
                        </span>
                      ) : hit.status === 'scheduled' ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={updatingId === hit.id}
                            onClick={() => handleMarkAttendance(hit, 'completed')}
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
                            disabled={updatingId === hit.id}
                            onClick={() => handleMarkAttendance(hit, 'absent')}
                            style={{ minBlockSize: '32px', padding: '0.25rem 0.65rem' }}
                          >
                            <ShieldAlert size={14} aria-hidden="true" />
                            <span>Absent</span>
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {hit.status === 'completed' ? (
                            <span className="badge badge-completed">
                              <CheckCircle2 size={13} aria-hidden="true" />
                              <span>Visited</span>
                            </span>
                          ) : (
                            <StatusBadge status={hit.status} />
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Slot Detail & Attendance Modal */}
      <ModalDialog
        open={Boolean(selectedSession)}
        title="Session Details"
        onClose={() => setSelectedSession(null)}
      >
        {selectedSession && (
          <div className="form-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <strong style={{ fontSize: '1rem' }}>{selectedSession.therapy_name}</strong>
              {selectedSession.status === 'completed' ? (
                <span className="badge badge-completed">
                  <CheckCircle2 size={13} aria-hidden="true" />
                  <span>Visited</span>
                </span>
              ) : (
                <StatusBadge status={selectedSession.status} />
              )}
            </div>

            <div className="detail-grid-2">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Patient</div>
                <strong>
                  {selectedSession.patient_name} ({selectedSession.patient_code})
                </strong>
                {selectedSession.patient_phone && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {selectedSession.patient_phone}
                  </div>
                )}
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Date &amp; Time</div>
                <strong>{formatReadableDate(selectedSession.session_date)}</strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {formatTime12h(selectedSession.start_time)} – {formatTime12h(selectedSession.end_time)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Booked On</div>
                <strong>{formatBookedDateTime(selectedSession.booked_at || selectedSession.created_at)}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Notes</div>
                <span>{selectedSession.notes || '—'}</span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              {selectedSession.status === 'scheduled' ? (
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={updatingId === selectedSession.id}
                    onClick={() => handleMarkAttendance(selectedSession, 'completed')}
                    style={{ background: '#e9f7ef', borderColor: '#bbf7d0', color: '#15803d' }}
                  >
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>Mark Visited</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={updatingId === selectedSession.id}
                    onClick={() => handleMarkAttendance(selectedSession, 'absent')}
                  >
                    <ShieldAlert size={14} aria-hidden="true" />
                    <span>Mark Absent</span>
                  </button>
                </div>
              ) : (
                <span />
              )}

              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelectedSession(null)}>
                Close
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </>
  );
}
