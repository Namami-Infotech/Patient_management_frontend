import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Stethoscope
} from 'lucide-react';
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

export default function PatientDashboard() {
  const [data, setData] = useState(null);
  const [date, setDate] = useState(todayISO());
  const [selectedSession, setSelectedSession] = useState(null);
  const [activeSessionTypeId, setActiveSessionTypeId] = useState(null);
  const [plannerData, setPlannerData] = useState(null);
  const [loadingPlanner, setLoadingPlanner] = useState(false);

  const [bookSlotModal, setBookSlotModal] = useState(null);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const today = todayISO();
  const isPastDate = date < today;

  const loadOverview = useCallback(async (preferredTypeId = null) => {
    const res = await api.getPatientOverview();
    setData(res);
    const items = res?.sessionStats?.items || [];
    if (res?.sessionStats?.has_active_plan && items.length > 0) {
      const kept = preferredTypeId
        ? items.find((i) => Number(i.session_type_id) === Number(preferredTypeId) && Number(i.remaining_sessions) > 0)
        : null;
      const firstOpen = kept || items.find((i) => Number(i.remaining_sessions) > 0) || items[0];
      setActiveSessionTypeId(firstOpen?.session_type_id || null);
    } else {
      setActiveSessionTypeId(null);
    }
    return res;
  }, []);

  useEffect(() => {
    loadOverview().catch((err) => setError(err.message));
  }, [loadOverview]);

  const allSessions = data?.sessions || [];
  const upcoming = allSessions.filter((s) => s.status === 'scheduled' && s.session_date >= today);
  const activeAssignment = data?.assignments?.[0];
  const stats = data?.sessionStats || {};
  const planItems = stats.items || [];
  const hasActivePlan = Boolean(stats.has_active_plan);
  const activePlanItem =
    planItems.find((i) => Number(i.session_type_id) === Number(activeSessionTypeId)) || null;

  const loadPlanner = useCallback(async (sessionTypeId, targetDate) => {
    if (!sessionTypeId || !targetDate) {
      setPlannerData(null);
      return;
    }
    setLoadingPlanner(true);
    try {
      const res = await api.getAppointmentPlanner({
        session_type_id: sessionTypeId,
        show_all: false,
        date: targetDate
      });
      setPlannerData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingPlanner(false);
    }
  }, []);

  useEffect(() => {
    if (!hasActivePlan || !activeSessionTypeId) {
      setPlannerData(null);
      return;
    }
    loadPlanner(activeSessionTypeId, date);
  }, [hasActivePlan, activeSessionTypeId, date, loadPlanner]);

  const dateSessions = allSessions.filter(
    (s) => s.session_date === date && ['scheduled', 'completed', 'absent'].includes(s.status)
  );

  // Fallback doctors list when no active booking plan remains
  const dayDoctors = [];
  const seenDocIds = new Set();
  for (const s of dateSessions) {
    const key = s.doctor_id || s.doctor_name;
    if (!seenDocIds.has(key)) {
      seenDocIds.add(key);
      dayDoctors.push({
        key,
        doctor_id: s.doctor_id,
        name: s.doctor_name,
        specialization: s.doctor_specialization || s.therapy_name
      });
    }
  }

  const bookingDoctors = hasActivePlan ? plannerData?.doctors || [] : [];

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!bookSlotModal || !activePlanItem) return;

    setBookingSubmitting(true);
    setError('');
    setFeedback('');
    try {
      await api.bookAppointmentSlot({
        package_item_id: activePlanItem.id,
        session_type_id: activePlanItem.session_type_id,
        doctor_id: Number(bookSlotModal.doctor.doctor_id),
        appointment_date: date,
        start_time: bookSlotModal.start_time,
        notes: bookingNotes.trim() || null
      });

      const bookedInfo = `${activePlanItem.session_type_name} booked with ${bookSlotModal.doctor.name} (${formatTime12h(bookSlotModal.start_time)})`;
      setBookSlotModal(null);
      setBookingNotes('');
      setFeedback(bookedInfo);

      const refreshedOverview = await loadOverview(activePlanItem.session_type_id);
      const nextItems = refreshedOverview?.sessionStats?.items || [];
      const stillOpen =
        nextItems.find(
          (i) => Number(i.session_type_id) === Number(activePlanItem.session_type_id) && Number(i.remaining_sessions) > 0
        ) || nextItems.find((i) => Number(i.remaining_sessions) > 0);
      if (refreshedOverview?.sessionStats?.has_active_plan && stillOpen) {
        await loadPlanner(stillOpen.session_type_id, date);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBookingSubmitting(false);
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

      {/* 4 Compact KPI Cards */}
      <section className="kpi-grid" aria-label="Patient summary">
        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Assigned</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {stats.total_assigned ?? 0}
            </div>
            <div className="kpi-sub">{stats.total_remaining ?? 0} left</div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', inlineSize: '36px', blockSize: '36px' }}>
            <ClipboardList size={18} aria-hidden="true" />
          </div>
        </article>

        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Booked</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {stats.total_booked ?? 0}
            </div>
            <div className="kpi-sub">of {stats.total_assigned ?? 0}</div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--info-soft)', color: 'var(--info)', inlineSize: '36px', blockSize: '36px' }}>
            <CalendarCheck size={18} aria-hidden="true" />
          </div>
        </article>

        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Taken</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {stats.all_time_taken ?? 0}
            </div>
            <div className="kpi-sub">Completed</div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--success-soft)', color: 'var(--success)', inlineSize: '36px', blockSize: '36px' }}>
            <CheckCircle2 size={18} aria-hidden="true" />
          </div>
        </article>

        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Upcoming</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {upcoming.length}
            </div>
            <div className="kpi-sub">{activeAssignment ? activeAssignment.doctor_name : '45 min'}</div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--mint-soft)', color: '#0f766e', inlineSize: '36px', blockSize: '36px' }}>
            <Stethoscope size={18} aria-hidden="true" />
          </div>
        </article>
      </section>

      {/* Full-Width Calendar Card (matches Admin Dashboard simplicity) */}
      <section className="card admin-fill-card" aria-label="Daily schedule calendar">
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

            {hasActivePlan && planItems.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                {planItems.map((item) => {
                  const isActive = Number(item.session_type_id) === Number(activeSessionTypeId);
                  const left = Number(item.remaining_sessions || 0);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`session-filter-pill${isActive ? ' active' : ''}${left <= 0 ? ' exhausted' : ''}`}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: '0.35rem',
                        padding: '0.32rem 0.65rem'
                      }}
                      onClick={() => {
                        setError('');
                        setActiveSessionTypeId(item.session_type_id);
                      }}
                    >
                      <span style={{ fontWeight: 700, fontSize: '0.8rem' }}>{item.session_type_name}</span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {left}/{item.total_sessions} left
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div
            className="planner-legend"
            style={{ marginBlockStart: 0, paddingBlockStart: 0, borderBlockStart: 0, gap: '0.7rem', fontSize: '0.78rem' }}
          >
            {isPastDate && hasActivePlan && (
              <span style={{ fontSize: '0.74rem', color: 'var(--warning)', fontWeight: 600 }}>
                Select today or future date to book
              </span>
            )}
            {hasActivePlan && (
              <span className="planner-legend-item">
                <span className="legend-dot available" aria-hidden="true" />
                <span>Available</span>
              </span>
            )}
            <span className="planner-legend-item">
              <span className="legend-dot booked" aria-hidden="true" />
              <span>{hasActivePlan ? 'Busy' : 'Booked'}</span>
            </span>
            {hasActivePlan && (
              <span className="planner-legend-item">
                <span className="legend-dot leave" aria-hidden="true" />
                <span>Leave</span>
              </span>
            )}
          </div>
        </div>

          {hasActivePlan && loadingPlanner ? (
            <p style={{ color: 'var(--text-muted)', paddingBlock: '1rem' }}>Loading available slots...</p>
          ) : hasActivePlan && bookingDoctors.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', paddingBlock: '1rem' }}>
              No {activePlanItem?.session_type_name || ''} doctors available.
            </p>
          ) : (
            <div className="planner-matrix-wrap" tabIndex={0} role="region" aria-label="Daily schedule slots">
              <table className="planner-matrix">
                <thead>
                  <tr>
                    <th scope="col" className="planner-time-col">
                      Time
                    </th>
                    {hasActivePlan ? (
                      bookingDoctors.map((doc) => (
                        <th key={doc.doctor_id} scope="col">
                          <div className="doc-col-head">
                            <span
                              className="avatar-circle"
                              style={{ inlineSize: '28px', blockSize: '28px', fontSize: '0.72rem' }}
                              aria-hidden="true"
                            >
                              {getInitials(doc.name)}
                            </span>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{doc.name}</div>
                              <div style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                                {doc.specialization || 'Specialist'}
                              </div>
                            </div>
                          </div>
                        </th>
                      ))
                    ) : dayDoctors.length === 0 ? (
                      <th scope="col">Doctor &amp; Slot</th>
                    ) : (
                      dayDoctors.map((doc) => (
                        <th key={doc.key} scope="col">
                          <div className="doc-col-head">
                            <span
                              className="avatar-circle"
                              style={{ inlineSize: '28px', blockSize: '28px', fontSize: '0.72rem' }}
                              aria-hidden="true"
                            >
                              {getInitials(doc.name)}
                            </span>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{doc.name}</div>
                              <div style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                                {doc.specialization || 'Specialist'}
                              </div>
                            </div>
                          </div>
                        </th>
                      ))
                    )}
                  </tr>
                </thead>
                <tbody>
                  {(hasActivePlan && plannerData?.rows ? plannerData.rows : CLINIC_SLOTS).map((slot) => (
                    <tr key={slot.start_time}>
                      <th scope="row" className="planner-time-col">
                        {formatTime12h(slot.start_time)} – {formatTime12h(slot.end_time)}
                      </th>
                      {hasActivePlan && plannerData?.rows ? (
                        bookingDoctors.map((doc) => {
                          const cell = slot.cells?.[doc.doctor_id];
                          const availability = cell?.availability;
                          const matchedOwnSession = dateSessions.find(
                            (s) =>
                              Number(s.doctor_id) === Number(doc.doctor_id) &&
                              timesOverlap(slot.start_time, slot.end_time, s.start_time, s.end_time)
                          );

                          if (availability === 'leave') {
                            return (
                              <td key={doc.doctor_id}>
                                <span className="planner-cell-btn leave" title={cell?.reason || 'On Leave'}>
                                  {cell?.label || 'On Leave'}
                                </span>
                              </td>
                            );
                          }

                          if (matchedOwnSession) {
                            const sessionStatus = matchedOwnSession.status;
                            const cellClass =
                              sessionStatus === 'completed'
                                ? 'visited'
                                : sessionStatus === 'absent'
                                  ? 'absent'
                                  : 'booked';
                            const statusLabel =
                              sessionStatus === 'completed'
                                ? 'Visited'
                                : sessionStatus === 'absent'
                                  ? 'Absent'
                                  : 'Confirmed';
                            return (
                              <td key={doc.doctor_id}>
                                <button
                                  type="button"
                                  className={`planner-cell-btn ${cellClass}`}
                                  title="View session details"
                                  onClick={() => setSelectedSession(matchedOwnSession)}
                                >
                                  <span style={{ fontWeight: 700, fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                                    {statusLabel}{' '}
                                    <span style={{ fontWeight: 500, opacity: 0.85 }}>
                                      ({matchedOwnSession.therapy_name})
                                    </span>
                                  </span>
                                  {(matchedOwnSession.booked_at || matchedOwnSession.created_at) && (
                                    <span style={{ fontSize: '0.66rem', opacity: 0.82, whiteSpace: 'nowrap' }}>
                                      {formatBookedDateTime(matchedOwnSession.booked_at || matchedOwnSession.created_at)}
                                    </span>
                                  )}
                                </button>
                              </td>
                            );
                          }

                          if (availability === 'completed' || availability === 'absent') {
                            return (
                              <td key={doc.doctor_id}>
                                <span
                                  className={`planner-cell-btn ${availability === 'completed' ? 'visited' : 'absent'}`}
                                  title={cell?.reason || cell?.label}
                                >
                                  {cell?.label || (availability === 'completed' ? 'Visited' : 'Absent')}
                                </span>
                              </td>
                            );
                          }

                          const slotPassed = availability === 'past' || isPastSlot(date, slot.start_time);
                          if (slotPassed && availability === 'available') {
                            return (
                              <td key={doc.doctor_id}>
                                <span
                                  className="planner-cell-btn empty"
                                  title="This time slot has already passed"
                                >
                                  Passed
                                </span>
                              </td>
                            );
                          }

                          if (availability === 'past') {
                            return (
                              <td key={doc.doctor_id}>
                                <span
                                  className="planner-cell-btn empty"
                                  title={cell?.reason || 'This time slot has already passed'}
                                >
                                  {cell?.label || 'Passed'}
                                </span>
                              </td>
                            );
                          }

                          if (availability === 'available') {
                            const canBook =
                              !isPastDate && activePlanItem && Number(activePlanItem.remaining_sessions || 0) > 0;
                            return (
                              <td key={doc.doctor_id}>
                                <button
                                  type="button"
                                  disabled={!canBook}
                                  className="planner-cell-btn available"
                                  title={
                                    isPastDate
                                      ? 'Select today or a future date'
                                      : !activePlanItem || Number(activePlanItem.remaining_sessions || 0) <= 0
                                        ? `No remaining ${activePlanItem?.session_type_name || ''} sessions`
                                        : `Book ${activePlanItem.session_type_name} with ${doc.name}`
                                  }
                                  onClick={() => {
                                    setError('');
                                    setBookingNotes('');
                                    setBookSlotModal({
                                      doctor: doc,
                                      start_time: slot.start_time,
                                      end_time: slot.end_time
                                    });
                                  }}
                                >
                                  <CheckCircle2 size={14} aria-hidden="true" style={{ marginInlineEnd: '0.3rem' }} />
                                  <span>Available</span>
                                </button>
                              </td>
                            );
                          }

                          const cellClass = availability === 'booked' ? 'booked' : 'conflict';
                          return (
                            <td key={doc.doctor_id}>
                              <span
                                className={`planner-cell-btn ${cellClass}`}
                                style={availability === 'booked' ? { opacity: 0.78 } : undefined}
                                title={cell?.reason || cell?.label}
                              >
                                {cell?.label || 'Busy'}
                              </span>
                            </td>
                          );
                        })
                      ) : dayDoctors.length === 0 ? (
                        <td>
                          <span className="planner-cell-btn empty">—</span>
                        </td>
                      ) : (
                        dayDoctors.map((doc) => {
                          const hit = dateSessions.find(
                            (s) =>
                              (s.doctor_id || s.doctor_name) === doc.key &&
                              timesOverlap(slot.start_time, slot.end_time, s.start_time, s.end_time)
                          );
                          if (hit) {
                            const hitClass =
                              hit.status === 'completed'
                                ? 'visited'
                                : hit.status === 'absent'
                                  ? 'absent'
                                  : 'booked';
                            const hitSuffix =
                              hit.status === 'completed'
                                ? ' · Visited'
                                : hit.status === 'absent'
                                  ? ' · Absent'
                                  : '';
                            return (
                              <td key={doc.key}>
                                <button
                                  type="button"
                                  className={`planner-cell-btn ${hitClass}`}
                                  title="View slot details"
                                  onClick={() => setSelectedSession(hit)}
                                >
                                  <span style={{ fontWeight: 700, fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                                    {hit.doctor_name}{' '}
                                    <span style={{ fontWeight: 500, opacity: 0.85 }}>
                                      ({hit.therapy_name}){hitSuffix}
                                    </span>
                                  </span>
                                  {(hit.booked_at || hit.created_at) && (
                                    <span style={{ fontSize: '0.66rem', opacity: 0.82, whiteSpace: 'nowrap' }}>
                                      {formatBookedDateTime(hit.booked_at || hit.created_at)}
                                    </span>
                                  )}
                                </button>
                              </td>
                            );
                          }
                          return (
                            <td key={doc.key}>
                              <span className="planner-cell-btn empty">—</span>
                            </td>
                          );
                        })
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </section>

      {/* Quick Book Appointment Modal */}
      <ModalDialog
        open={Boolean(bookSlotModal)}
        title="Book Appointment"
        onClose={() => !bookingSubmitting && setBookSlotModal(null)}
      >
        {bookSlotModal && activePlanItem && (
          <form onSubmit={handleConfirmBooking} className="form-stack">
            <div className="alert alert-info" style={{ margin: 0 }}>
              <div style={{ fontSize: '0.86rem' }}>
                <div>
                  <strong>{activePlanItem.session_type_name}</strong> ({activePlanItem.remaining_sessions} left)
                </div>
                <div style={{ marginBlockStart: '0.2rem' }}>
                  <strong>{bookSlotModal.doctor.name}</strong> ({bookSlotModal.doctor.specialization || 'Specialist'})
                </div>
                <div style={{ marginBlockStart: '0.2rem' }}>
                  {formatReadableDate(date)} · {formatTime12h(bookSlotModal.start_time)} –{' '}
                  {formatTime12h(bookSlotModal.end_time)}
                </div>
              </div>
            </div>

            <div className="field">
              <label htmlFor="pat-dash-appt-notes">Notes</label>
              <input
                id="pat-dash-appt-notes"
                type="text"
                autoFocus
                placeholder="Optional note"
                value={bookingNotes}
                onChange={(e) => setBookingNotes(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={bookingSubmitting}
                onClick={() => setBookSlotModal(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={bookingSubmitting}>
                {bookingSubmitting ? 'Booking...' : 'Confirm Booking'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Session Detail Modal */}
      <ModalDialog
        open={Boolean(selectedSession)}
        title="Session Details"
        onClose={() => setSelectedSession(null)}
      >
        {selectedSession && (
          <div className="form-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <strong style={{ fontSize: '1rem' }}>{selectedSession.therapy_name}</strong>
              <StatusBadge status={selectedSession.status} />
            </div>

            <div className="detail-grid-2">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Date</div>
                <strong>{formatReadableDate(selectedSession.session_date)}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Time (45 min)</div>
                <strong>
                  {formatTime12h(selectedSession.start_time)} – {formatTime12h(selectedSession.end_time)}
                </strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Doctor</div>
                <strong>{selectedSession.doctor_name}</strong>
                {selectedSession.doctor_specialization && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    {selectedSession.doctor_specialization}
                  </div>
                )}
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

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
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
