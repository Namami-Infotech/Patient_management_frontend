import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Ban,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Stethoscope,
  Trash2,
  XCircle
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import ModalDialog from '../../components/ModalDialog';
import ResponsiveTable from '../../components/ResponsiveTable';
import StatusBadge from '../../components/StatusBadge';
import { addDaysISO, formatReadableDate, formatTime12h, isPastSlot, timesOverlap, todayISO } from '../../utils/time';

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function formatDatePill(dateStr, today) {
  const d = new Date(`${dateStr}T00:00:00`);
  return {
    weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
    monthDay: d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' }),
    isToday: dateStr === today
  };
}

function findActivePackage(packages = []) {
  return (
    packages.find(
      (p) =>
        p.status === 'active' &&
        (p.items || []).reduce((sum, i) => sum + Number(i.remaining_sessions || 0), 0) > 0
    ) || null
  );
}

export default function BookAppointmentPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const today = todayISO();

  // 3-step booking flow:
  // Admin: 1 Patient -> 2 Slots -> 3 Review
  // Patient: starts at 2 Slots (Assigned Plan checked) -> 3 Review
  const [step, setStep] = useState(isAdmin ? 1 : 2);

  // Admin: Step 1 Patient Dropdown
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');

  // Assigned Fixed Plan (from Admin Assign Sessions)
  const [activePackage, setActivePackage] = useState(null);
  const [noPlanMessage, setNoPlanMessage] = useState('');
  const [loadingPlan, setLoadingPlan] = useState(false);

  // Step 2: Calendar & Staged Selected Slots (not confirmed until Step 3)
  const [activeSessionTypeId, setActiveSessionTypeId] = useState(null);
  const [selectedSlots, setSelectedSlots] = useState([]);
  const [stripStartDate, setStripStartDate] = useState(today);
  const [slotDate, setSlotDate] = useState(today);
  const [plannerData, setPlannerData] = useState(null);
  const [loadingPlanner, setLoadingPlanner] = useState(false);

  // Slot Modal
  const [modalSlot, setModalSlot] = useState(null);
  const [bookingNotes, setBookingNotes] = useState('');

  // View Selected Modal & Step 3 Confirmed List
  const [showSelectedModal, setShowSelectedModal] = useState(false);
  const [confirmedAppointments, setConfirmedAppointments] = useState([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    let mounted = true;
    async function init() {
      try {
        if (isAdmin) {
          const patRes = await api.listBookingPatients();
          if (!mounted) return;
          setPatients(patRes.patients || []);
        } else {
          setLoadingPlan(true);
          const pkgRes = await api.listAppointmentPackages();
          if (!mounted) return;
          const active = findActivePackage(pkgRes.packages || []);
          if (active) {
            setActivePackage(active);
            const firstOpen = active.items.find((i) => i.remaining_sessions > 0) || active.items[0];
            setActiveSessionTypeId(firstOpen?.session_type_id || null);
            setNoPlanMessage('');
          } else {
            setActivePackage(null);
            setNoPlanMessage('No active session plan assigned yet.');
          }
          setLoadingPlan(false);
        }
      } catch (err) {
        if (mounted) {
          setError(err.message);
          setLoadingPlan(false);
        }
      }
    }
    init();
    return () => {
      mounted = false;
    };
  }, [isAdmin]);

  const planItems = activePackage?.items || [];
  const activePlanItem =
    planItems.find((i) => Number(i.session_type_id) === Number(activeSessionTypeId)) || null;

  const fetchPlannerForDate = async (sessionTypeId, date, patientId) => {
    if (!sessionTypeId || !date) return;
    setLoadingPlanner(true);
    try {
      const plannerRes = await api.getAppointmentPlanner({
        session_type_id: sessionTypeId,
        show_all: false,
        patient_id: isAdmin ? patientId : undefined,
        date
      });
      setPlannerData(plannerRes);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingPlanner(false);
    }
  };

  useEffect(() => {
    if (step !== 2 || !activePackage || !activeSessionTypeId) return;
    fetchPlannerForDate(activeSessionTypeId, slotDate, selectedPatientId);
  }, [step, slotDate, activeSessionTypeId, activePackage?.id]);

  const handleLoadPatientPlan = async (e) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    setNoPlanMessage('');

    if (!selectedPatientId) {
      setError('Select a patient first.');
      return;
    }

    setLoadingPlan(true);
    try {
      const pkgRes = await api.listAppointmentPackages(selectedPatientId);
      const active = findActivePackage(pkgRes.packages || []);
      if (!active) {
        setActivePackage(null);
        setActiveSessionTypeId(null);
        setSelectedSlots([]);
        setConfirmedAppointments([]);
        setNoPlanMessage('No active session plan. Assign sessions in Patients first.');
        return;
      }

      setActivePackage(active);
      const firstOpen = active.items.find((i) => i.remaining_sessions > 0) || active.items[0];
      setActiveSessionTypeId(firstOpen?.session_type_id || null);
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingPlan(false);
    }
  };

  const getStagedCountForType = (sessionTypeId) =>
    selectedSlots.filter((s) => Number(s.session_type_id) === Number(sessionTypeId)).length;

  const getRemainingForItem = (item) => {
    if (!item) return 0;
    return Math.max(0, Number(item.remaining_sessions) - getStagedCountForType(item.session_type_id));
  };

  const openSlotModal = (doc, row, existingDraft = null) => {
    if (!activePlanItem) return;
    setError('');

    if (existingDraft) {
      setBookingNotes(existingDraft.notes || '');
      setModalSlot({
        doctor: doc,
        start_time: row.start_time,
        end_time: row.end_time,
        existingDraft
      });
      return;
    }

    if (getRemainingForItem(activePlanItem) <= 0) {
      setError(`No remaining ${activePlanItem.session_type_name} sessions.`);
      return;
    }

    setBookingNotes('');
    setModalSlot({
      doctor: doc,
      start_time: row.start_time,
      end_time: row.end_time,
      existingDraft: null
    });
  };

  const handleStageSlot = (e) => {
    e.preventDefault();
    if (!modalSlot || !activePlanItem) return;

    const slotKey = `${slotDate}__${modalSlot.start_time}__${modalSlot.doctor.doctor_id}`;

    if (modalSlot.existingDraft) {
      setSelectedSlots((prev) =>
        prev.map((s) => (s.key === modalSlot.existingDraft.key ? { ...s, notes: bookingNotes.trim() } : s))
      );
      setFeedback('Slot notes updated.');
    } else {
      const overlap = selectedSlots.find(
        (s) =>
          s.appointment_date === slotDate &&
          timesOverlap(s.start_time, s.end_time, modalSlot.start_time, modalSlot.end_time)
      );
      if (overlap) {
        setError(`Already selected ${overlap.session_type_name} at this time.`);
        setModalSlot(null);
        return;
      }

      const newDraft = {
        key: slotKey,
        session_type_id: activePlanItem.session_type_id,
        session_type_name: activePlanItem.session_type_name,
        package_item_id: activePlanItem.id,
        doctor_id: Number(modalSlot.doctor.doctor_id),
        doctor_name: modalSlot.doctor.name,
        doctor_specialization: modalSlot.doctor.specialization,
        appointment_date: slotDate,
        start_time: modalSlot.start_time,
        end_time: modalSlot.end_time,
        notes: bookingNotes.trim()
      };

      setSelectedSlots((prev) => [...prev, newDraft]);
      setFeedback('Slot selected.');
    }

    setModalSlot(null);
    setBookingNotes('');
  };

  const handleRemoveDraftSlot = (slotKey) => {
    setSelectedSlots((prev) => prev.filter((s) => s.key !== slotKey));
    setModalSlot(null);
    setError('');
  };

  const handleConfirmAllSlots = async () => {
    if (!selectedSlots.length || !activePackage) return;

    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      const res = await api.bookAppointmentBatch({
        package_id: activePackage.id,
        patient_id: isAdmin ? Number(selectedPatientId) : undefined,
        slots: selectedSlots.map((s) => ({
          package_item_id: s.package_item_id,
          session_type_id: s.session_type_id,
          doctor_id: s.doctor_id,
          appointment_date: s.appointment_date,
          start_time: s.start_time,
          notes: s.notes || null
        }))
      });

      setActivePackage(res.package);
      setSelectedSlots([]);

      const apptRes = await api.listAppointments(isAdmin ? selectedPatientId : undefined);
      setConfirmedAppointments(apptRes.appointments || []);
      setFeedback('Confirmed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelAppointment = async (apptId) => {
    setError('');
    setFeedback('');
    try {
      await api.cancelAppointment(apptId);
      setFeedback('Appointment cancelled.');
      const [apptRes, pkgRes] = await Promise.all([
        api.listAppointments(isAdmin ? selectedPatientId : undefined),
        api.listAppointmentPackages(isAdmin ? selectedPatientId : undefined)
      ]);
      setConfirmedAppointments(apptRes.appointments || []);
      const active = findActivePackage(pkgRes.packages || []);
      if (active) {
        setActivePackage(active);
      } else if (activePackage) {
        const match = (pkgRes.packages || []).find((p) => p.id === activePackage.id);
        if (match) setActivePackage(match);
      }
      if (step === 2 && activeSessionTypeId) {
        await fetchPlannerForDate(activeSessionTypeId, slotDate, selectedPatientId);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const resetForNext = async () => {
    setError('');
    setFeedback('');
    setSelectedSlots([]);
    setConfirmedAppointments([]);
    setPlannerData(null);

    if (isAdmin) {
      setSelectedPatientId('');
      setActivePackage(null);
      setActiveSessionTypeId(null);
      setNoPlanMessage('');
      setStep(1);
    } else {
      setLoadingPlan(true);
      try {
        const pkgRes = await api.listAppointmentPackages();
        const active = findActivePackage(pkgRes.packages || []);
        setActivePackage(active);
        if (active) {
          const firstOpen = active.items.find((i) => i.remaining_sessions > 0) || active.items[0];
          setActiveSessionTypeId(firstOpen?.session_type_id || null);
          setNoPlanMessage('');
        } else {
          setNoPlanMessage('All assigned sessions are booked.');
        }
        setStep(2);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoadingPlan(false);
      }
    }
  };

  const selectedPatient = patients.find((p) => String(p.patient_id) === String(selectedPatientId)) || null;
  const patientDisplayName = isAdmin
    ? selectedPatient?.name || 'Patient'
    : activePackage?.patient_name || user?.name || 'Patient';
  const patientSubText = isAdmin
    ? selectedPatient
      ? `${selectedPatient.patient_code} · ${selectedPatient.phone}`
      : ''
    : activePackage?.patient_code || '';

  const totalPlanSessions = planItems.reduce((sum, i) => sum + Number(i.total_sessions || 0), 0);
  const totalConfirmedCount = planItems.reduce(
    (sum, i) => sum + (Number(i.total_sessions || 0) - Number(i.remaining_sessions || 0)),
    0
  );
  const totalStagedCount = selectedSlots.length;
  const totalCoveredCount = totalConfirmedCount + totalStagedCount;

  const dateStripDays = Array.from({ length: 5 }, (_, idx) => addDaysISO(stripStartDate, idx));

  const hasLeaveConflictOnDate = Boolean(
    plannerData?.rows?.some((r) =>
      Object.values(r.cells || {}).some((c) => c.availability === 'leave')
    )
  );

  const selectedCountOnDate = selectedSlots.filter((s) => s.appointment_date === slotDate).length;
  const dayBookedTotal = (plannerData?.patient_appointments_count || 0) + selectedCountOnDate;

  const stagedColumns = [
    { key: 'appointment_date', label: 'Date', render: (r) => formatReadableDate(r.appointment_date) },
    {
      key: 'time',
      label: 'Time',
      render: (r) => `${formatTime12h(r.start_time)} – ${formatTime12h(r.end_time)}`
    },
    { key: 'session_type_name', label: 'Session' },
    { key: 'doctor_name', label: 'Doctor' },
    { key: 'notes', label: 'Notes', render: (r) => r.notes || '—' },
    {
      key: 'status',
      label: 'State',
      render: () => <span className="badge badge-pending">Pending</span>
    },
    {
      key: 'actions',
      label: 'Action',
      render: (r) => (
        <button
          type="button"
          className="btn btn-danger btn-icon"
          aria-label="Remove slot"
          title="Remove"
          onClick={() => handleRemoveDraftSlot(r.key)}
        >
          <Trash2 size={15} aria-hidden="true" />
        </button>
      )
    }
  ];

  const confirmedColumns = [
    { key: 'appointment_date', label: 'Date', render: (r) => formatReadableDate(r.appointment_date) },
    {
      key: 'time',
      label: 'Time',
      render: (r) => `${formatTime12h(r.start_time)} – ${formatTime12h(r.end_time)}`
    },
    { key: 'session_type_name', label: 'Session' },
    { key: 'doctor_name', label: 'Doctor' },
    { key: 'notes', label: 'Notes', render: (r) => r.notes || '—' },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Action',
      render: (r) =>
        r.status === 'scheduled' ? (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => handleCancelAppointment(r.id)}
          >
            <XCircle size={14} aria-hidden="true" />
            <span>Cancel</span>
          </button>
        ) : (
          <span>—</span>
        )
    }
  ];

  const wizardStepDefs = isAdmin
    ? [
        { num: 1, label: 'Patient' },
        { num: 2, label: 'Slots' },
        { num: 3, label: 'Review' }
      ]
    : [
        { num: 1, label: 'Plan' },
        { num: 2, label: 'Slots' },
        { num: 3, label: 'Review' }
      ];

  return (
    <>
      <section className="card wizard-header-card" aria-label="Booking progress">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
          <ol className="wizard-steps wizard-steps--3">
            {wizardStepDefs.map((s) => {
              const isDone = step > s.num || (!isAdmin && s.num === 1);
              const isActive = step === s.num;
              return (
                <li
                  key={s.num}
                  className={`wizard-step${isDone ? ' done' : ''}${isActive ? ' active' : ''}`}
                >
                  <span className="wizard-step-num" aria-hidden="true">
                    {isDone ? <Check size={14} /> : s.num}
                  </span>
                  <span>{s.label}</span>
                </li>
              );
            })}
          </ol>
          <span className="badge badge-scheduled" style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem' }}>
            Step {step} of 3
          </span>
        </div>
      </section>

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

      {/* STEP 1 (Admin): Select Patient Dropdown */}
      {step === 1 && isAdmin && (
        <form onSubmit={handleLoadPatientPlan} className="form-stack">
          <section className="card form-stack" aria-labelledby="step1-patient-title">
            <h3 id="step1-patient-title" style={{ fontSize: '1.05rem' }}>
              Select Patient
            </h3>

            <div className="field" style={{ maxInlineSize: '420px' }}>
              <label htmlFor="booking-patient">
                Patient <span aria-hidden="true">*</span>
              </label>
              <select
                id="booking-patient"
                required
                value={selectedPatientId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedPatientId(nextId);
                  setError('');
                  setNoPlanMessage('');
                  if (activePackage && String(activePackage.patient_id) !== String(nextId)) {
                    setActivePackage(null);
                    setSelectedSlots([]);
                    setConfirmedAppointments([]);
                    setActiveSessionTypeId(null);
                    setPlannerData(null);
                  }
                }}
              >
                <option value="">-- Select Patient --</option>
                {patients.map((p) => (
                  <option key={p.patient_id} value={p.patient_id}>
                    {p.name} ({p.patient_code}) · {p.phone}
                  </option>
                ))}
              </select>
            </div>

            {noPlanMessage && (
              <div className="alert alert-info" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
                <span>{noPlanMessage}</span>
                <Link to="/admin/patients" className="btn btn-primary btn-sm">
                  Patients
                </Link>
              </div>
            )}

            <div
              className="booking-footer-bar"
              style={{ paddingBlockStart: '0.75rem', borderBlockStart: '1px solid var(--border-color)' }}
            >
              <span style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                {selectedPatient ? `${selectedPatient.name} (${selectedPatient.patient_code})` : ''}
              </span>
              <button type="submit" className="btn btn-primary" disabled={!selectedPatientId || loadingPlan}>
                <span>{loadingPlan ? 'Loading...' : 'Next'}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </section>
        </form>
      )}

      {/* Unassigned Guard */}
      {step === 2 && loadingPlan && (
        <section className="card">
          <p style={{ color: 'var(--text-muted)' }}>Loading...</p>
        </section>
      )}

      {step === 2 && !loadingPlan && !activePackage && (
        <section className="card form-stack">
          <div className="alert alert-info" style={{ margin: 0 }}>
            <span>{noPlanMessage || 'No active session plan assigned.'}</span>
          </div>
          <div>
            {isAdmin ? (
              <div style={{ display: 'flex', gap: '0.6rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
                  Back
                </button>
                <Link to="/admin/patients" className="btn btn-primary">
                  Patients
                </Link>
              </div>
            ) : (
              <Link to="/patient" className="btn btn-secondary">
                Profile
              </Link>
            )}
          </div>
        </section>
      )}

      {/* STEP 2: Calendar Matrix */}
      {step === 2 && !loadingPlan && activePackage && (
        <>
          <div className="booking-summary-band">
            <section className="card summary-patient-sessions" aria-label="Assigned sessions">
              <div className="summary-patient-box">
                <span className="avatar-circle" aria-hidden="true">
                  {getInitials(patientDisplayName)}
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1rem' }}>{patientDisplayName}</div>
                  {patientSubText && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{patientSubText}</div>
                  )}
                </div>
              </div>

              <div className="selected-sessions-strip" role="group" aria-label="Session types">
                {planItems.map((item) => {
                  const isActive = Number(item.session_type_id) === Number(activeSessionTypeId);
                  const confirmed = item.total_sessions - item.remaining_sessions;
                  const staged = getStagedCountForType(item.session_type_id);
                  const left = getRemainingForItem(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`session-filter-pill${isActive ? ' active' : ''}${left <= 0 ? ' exhausted' : ''}`}
                      onClick={() => {
                        setError('');
                        setActiveSessionTypeId(item.session_type_id);
                      }}
                    >
                      <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{item.session_type_name}</span>
                      <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {confirmed + staged} / {item.total_sessions} ({left} left)
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="card summary-totals-card" aria-label="Totals">
              <div className="summary-total-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  <Calendar size={13} aria-hidden="true" />
                  <span>Sessions</span>
                </div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, fontFamily: 'var(--font-display)', lineHeight: 1.15 }}>
                  {totalPlanSessions}
                </div>
              </div>

              <div className="summary-total-box">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  <Clock size={13} aria-hidden="true" />
                  <span>Duration</span>
                </div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, fontFamily: 'var(--font-display)', lineHeight: 1.15 }}>
                  {totalPlanSessions * 45} min
                </div>
              </div>
            </section>
          </div>

          <div className="planner-workbench">
            <div className="planner-main-col">
              {/* Compact Single-Row Date Strip */}
              <section className="card" style={{ padding: '0.4rem 0.75rem' }} aria-label="Select Date">
                <div className="date-strip-wrap" style={{ gap: '0.55rem' }}>
                  <div className="date-strip">
                    <button
                      type="button"
                      className="btn btn-secondary btn-icon"
                      aria-label="Previous days"
                      disabled={stripStartDate <= today}
                      onClick={() => {
                        const prev = addDaysISO(stripStartDate, -1);
                        setStripStartDate(prev < today ? today : prev);
                      }}
                    >
                      <ChevronLeft size={15} aria-hidden="true" />
                    </button>

                    {dateStripDays.map((dStr) => {
                      const { weekday, monthDay, isToday } = formatDatePill(dStr, today);
                      const isActive = dStr === slotDate;
                      return (
                        <button
                          key={dStr}
                          type="button"
                          className={`date-pill-btn${isActive ? ' active' : ''}`}
                          onClick={() => setSlotDate(dStr)}
                        >
                          <span style={{ fontWeight: 500 }}>{weekday} {monthDay}</span>
                          {isToday && <span style={{ fontSize: '0.66rem', opacity: 0.9 }}>Today</span>}
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      className="btn btn-secondary btn-icon"
                      aria-label="Next day"
                      onClick={() => setStripStartDate((d) => addDaysISO(d, 1))}
                    >
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>

                    <input
                      type="date"
                      aria-label="Jump to date"
                      min={today}
                      value={slotDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        setSlotDate(val);
                        setStripStartDate(val);
                      }}
                      style={{
                        minBlockSize: '34px',
                        padding: '0.2rem 0.45rem',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-color)',
                        fontSize: '0.82rem'
                      }}
                    />
                  </div>

                  {plannerData && (
                    <div className={`patient-day-banner ${dayBookedTotal === 0 ? 'clear' : 'busy'}`} style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}>
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>{dayBookedTotal === 0 ? 'No conflicts' : `${dayBookedTotal} booked`}</span>
                    </div>
                  )}
                </div>
              </section>

              {/* Available Slots Matrix */}
              <section className="card admin-fill-card" style={{ padding: '0.55rem 0.85rem' }} aria-labelledby="available-slots-title">
                <div className="card-header" style={{ marginBlockEnd: '0.38rem', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <h3 id="available-slots-title" style={{ fontSize: '0.96rem' }}>
                      Available Slots
                    </h3>
                    {activePlanItem && (
                      <span className="badge badge-scheduled" style={{ fontSize: '0.72rem', padding: '0.15rem 0.5rem' }}>
                        {activePlanItem.session_type_name}
                      </span>
                    )}
                  </div>

                  <div
                    className="planner-legend"
                    style={{
                      marginBlockStart: 0,
                      paddingBlockStart: 0,
                      borderBlockStart: 0,
                      gap: '0.68rem',
                      fontSize: '0.74rem'
                    }}
                  >
                    <span className="planner-legend-item">
                      <span className="legend-dot available" aria-hidden="true" />
                      <span>Available</span>
                    </span>
                    <span className="planner-legend-item">
                      <span className="legend-dot selected" aria-hidden="true" />
                      <span>Selected</span>
                    </span>
                    <span className="planner-legend-item">
                      <span className="legend-dot booked" aria-hidden="true" />
                      <span>Doctor Busy</span>
                    </span>
                    <span className="planner-legend-item">
                      <span className="legend-dot conflict" aria-hidden="true" />
                      <span>Confirmed / Overlap</span>
                    </span>
                    <span className="planner-legend-item">
                      <span className="legend-dot leave" aria-hidden="true" />
                      <span>Leave</span>
                    </span>
                  </div>
                </div>

                {loadingPlanner ? (
                  <p style={{ color: 'var(--text-muted)', paddingBlock: '1.25rem' }}>Loading...</p>
                ) : !plannerData || plannerData.doctors.length === 0 ? (
                  <div className="alert alert-info">
                    <Stethoscope size={18} aria-hidden="true" />
                    <span>No {activePlanItem?.session_type_name} doctors found.</span>
                  </div>
                ) : (
                  <div className="planner-matrix-wrap" tabIndex={0} role="region" aria-label="Doctor slot grid">
                    <table className="planner-matrix">
                      <thead>
                        <tr>
                          <th scope="col" className="planner-time-col">
                            Time
                          </th>
                          {plannerData.doctors.map((doc) => (
                            <th key={doc.doctor_id} scope="col">
                              <div className="doc-col-head">
                                <span
                                  className="avatar-circle"
                                  style={{ inlineSize: '32px', blockSize: '32px', fontSize: '0.76rem' }}
                                  aria-hidden="true"
                                >
                                  {getInitials(doc.name)}
                                </span>
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{doc.name}</div>
                                  <div style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                                    {doc.specialization || 'General'}
                                  </div>
                                </div>
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {plannerData.rows.map((row) => (
                          <tr key={row.start_time}>
                            <th scope="row" className="planner-time-col">
                              {formatTime12h(row.start_time)} – {formatTime12h(row.end_time)}
                            </th>
                            {plannerData.doctors.map((doc) => {
                              const cell = row.cells[doc.doctor_id];

                              // 1. Staged selection on this exact doctor + slot
                              const exactDraft = selectedSlots.find(
                                (s) =>
                                  s.appointment_date === slotDate &&
                                  Number(s.doctor_id) === Number(doc.doctor_id) &&
                                  timesOverlap(s.start_time, s.end_time, row.start_time, row.end_time)
                              );
                              if (exactDraft) {
                                return (
                                  <td key={doc.doctor_id}>
                                    <button
                                      type="button"
                                      className="planner-cell-btn selected"
                                      title="Pending confirmation — click to edit or remove"
                                      onClick={() => openSlotModal(doc, row, exactDraft)}
                                    >
                                      <Check size={14} aria-hidden="true" style={{ marginInlineEnd: '0.3rem' }} />
                                      <span>Selected</span>
                                    </button>
                                  </td>
                                );
                              }

                              // 2. Time-overlap with another staged slot at the SAME time on the same day
                              const patientDraftOverlap = selectedSlots.find(
                                (s) =>
                                  s.appointment_date === slotDate &&
                                  timesOverlap(s.start_time, s.end_time, row.start_time, row.end_time)
                              );
                              if (patientDraftOverlap) {
                                return (
                                  <td key={doc.doctor_id}>
                                    <span
                                      className="planner-cell-btn conflict"
                                      title={`Overlap with selected ${patientDraftOverlap.session_type_name}`}
                                    >
                                      <Ban size={13} aria-hidden="true" style={{ marginInlineEnd: '0.3rem' }} />
                                      <span>Time Busy</span>
                                    </span>
                                  </td>
                                );
                              }

                              // 3. DB slot status
                              const availability = cell?.availability;
                              const slotPassed = availability === 'past' || isPastSlot(slotDate, row.start_time);
                              const isAvailable = availability === 'available' && !slotPassed;
                              const canSelect = isAvailable && activePlanItem && getRemainingForItem(activePlanItem) > 0;

                              if (isAvailable) {
                                return (
                                  <td key={doc.doctor_id}>
                                    <button
                                      type="button"
                                      disabled={!canSelect}
                                      className="planner-cell-btn available"
                                      onClick={() => openSlotModal(doc, row)}
                                    >
                                      <CheckCircle2 size={14} aria-hidden="true" style={{ marginInlineEnd: '0.3rem' }} />
                                      <span>Available</span>
                                    </button>
                                  </td>
                                );
                              }

                              if (slotPassed && (availability === 'available' || availability === 'past')) {
                                return (
                                  <td key={doc.doctor_id}>
                                    <span
                                      className="planner-cell-btn empty"
                                      title={cell?.reason || 'This time slot has already passed'}
                                    >
                                      <span>{cell?.label || 'Passed'}</span>
                                    </span>
                                  </td>
                                );
                              }

                              const cellClass =
                                availability === 'completed'
                                  ? 'visited'
                                  : availability === 'absent'
                                    ? 'absent'
                                    : availability === 'booked'
                                      ? 'booked'
                                      : availability === 'leave'
                                        ? 'leave'
                                        : 'conflict';

                              return (
                                <td key={doc.doctor_id}>
                                  <span
                                    className={`planner-cell-btn ${cellClass}`}
                                    title={cell?.reason || cell?.label}
                                  >
                                    <span>{cell?.label || 'Busy'}</span>
                                  </span>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>

            {/* Right Sidebar */}
            <aside className="planner-side-col" aria-label="Progress">
              <section className="card form-stack" style={{ padding: '0.75rem 0.9rem', gap: '0.5rem' }}>
                <div className="card-header" style={{ marginBlockEnd: 0 }}>
                  <h3 style={{ fontSize: '0.96rem' }}>Progress</h3>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-hover)' }}>
                    {totalCoveredCount} / {totalPlanSessions}
                  </span>
                </div>

                <div className="progress-track" aria-hidden="true">
                  <div
                    className="progress-fill"
                    style={{
                      inlineSize: `${totalPlanSessions ? Math.round((totalCoveredCount / totalPlanSessions) * 100) : 0}%`
                    }}
                  />
                </div>

                <div className="form-stack" style={{ gap: '0.45rem' }}>
                  {planItems.map((item) => {
                    const confirmed = item.total_sessions - item.remaining_sessions;
                    const staged = getStagedCountForType(item.session_type_id);
                    const covered = confirmed + staged;
                    const pct = item.total_sessions ? Math.round((covered / item.total_sessions) * 100) : 0;
                    const isActive = Number(item.session_type_id) === Number(activeSessionTypeId);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`progress-session-row${isActive ? ' active' : ''}`}
                        style={{ padding: '0.45rem 0.6rem', gap: '0.3rem' }}
                        onClick={() => {
                          setError('');
                          setActiveSessionTypeId(item.session_type_id);
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>{item.session_type_name}</span>
                          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                            {covered} / {item.total_sessions}
                          </span>
                        </div>
                        <div className="progress-track" aria-hidden="true">
                          <div className="progress-fill" style={{ inlineSize: `${pct}%` }} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="card" style={{ padding: '0.65rem 0.85rem' }} aria-label="Status">
                <div className={`alert ${hasLeaveConflictOnDate ? 'alert-error' : 'alert-success'}`} style={{ margin: 0, padding: '0.55rem 0.75rem' }}>
                  {hasLeaveConflictOnDate ? (
                    <AlertCircle size={16} aria-hidden="true" />
                  ) : (
                    <CheckCircle2 size={16} aria-hidden="true" />
                  )}
                  <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>
                    {hasLeaveConflictOnDate ? 'Leave on date' : 'No conflicts'}
                  </span>
                </div>
              </section>
            </aside>
          </div>

          {/* Footer Bar */}
          <section className="card booking-footer-bar" aria-label="Navigation">
            <div>
              {isAdmin && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setError('');
                    setStep(1);
                  }}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  <span>Back</span>
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                aria-label={`View selected slots (${selectedSlots.length})`}
                title="View selected slots"
                onClick={() => setShowSelectedModal(true)}
              >
                <Eye size={16} aria-hidden="true" />
                <span>{selectedSlots.length}</span>
              </button>

              <button
                type="button"
                className="btn btn-primary"
                disabled={selectedSlots.length === 0 && confirmedAppointments.length === 0}
                onClick={() => {
                  setError('');
                  setStep(3);
                }}
              >
                <span>Next</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* Slot Modal */}
          <ModalDialog
            open={Boolean(modalSlot)}
            title={modalSlot?.existingDraft ? 'Edit Slot' : 'Select Slot'}
            onClose={() => setModalSlot(null)}
          >
            {modalSlot && activePlanItem && (
              <form onSubmit={handleStageSlot} className="form-stack">
                <div className="alert alert-info" style={{ margin: 0 }}>
                  <div style={{ fontSize: '0.86rem' }}>
                    <div>
                      <strong>{modalSlot.doctor.name}</strong> · {activePlanItem.session_type_name}
                    </div>
                    <div style={{ marginBlockStart: '0.15rem' }}>
                      {formatReadableDate(slotDate)} · {formatTime12h(modalSlot.start_time)} –{' '}
                      {formatTime12h(modalSlot.end_time)}
                    </div>
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="appt-notes">Notes</label>
                  <input
                    id="appt-notes"
                    type="text"
                    autoFocus
                    placeholder="Optional note"
                    value={bookingNotes}
                    onChange={(e) => setBookingNotes(e.target.value)}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.6rem' }}>
                  <div>
                    {modalSlot.existingDraft && (
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => handleRemoveDraftSlot(modalSlot.existingDraft.key)}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '0.6rem' }}>
                    <button type="button" className="btn btn-secondary" onClick={() => setModalSlot(null)}>
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary">
                      Submit
                    </button>
                  </div>
                </div>
              </form>
            )}
          </ModalDialog>

          {/* Selected Slots Modal */}
          <ModalDialog
            open={showSelectedModal}
            title={`Selected (${selectedSlots.length})`}
            onClose={() => setShowSelectedModal(false)}
          >
            <ResponsiveTable
              caption="Selected Slots"
              hideCaption
              columns={stagedColumns}
              rows={selectedSlots}
              paginated
              defaultPageSize={5}
              emptyMessage="No slots selected."
            />
          </ModalDialog>
        </>
      )}

      {/* STEP 3: Review & Confirm */}
      {step === 3 && activePackage && (
        <section className="card form-stack admin-fill-card" aria-labelledby="step3-review-title">
          <div className="card-header" style={{ marginBlockEnd: 0 }}>
            <div>
              <h3 id="step3-review-title" style={{ fontSize: '1.08rem' }}>
                {selectedSlots.length > 0 ? 'Review' : 'Confirmed'}
              </h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                {patientDisplayName} · {totalConfirmedCount} / {totalPlanSessions} confirmed
              </p>
            </div>
            <span className={`badge ${selectedSlots.length > 0 ? 'badge-pending' : 'badge-completed'}`}>
              {selectedSlots.length > 0 ? `${selectedSlots.length} pending` : 'Confirmed'}
            </span>
          </div>

          {selectedSlots.length > 0 && (
            <ResponsiveTable
              caption="Pending Slots"
              hideCaption
              columns={stagedColumns}
              rows={selectedSlots}
              paginated
              defaultPageSize={8}
              emptyMessage="No pending slots."
            />
          )}

          {confirmedAppointments.length > 0 && (
            <div className="form-stack">
              <h4 style={{ fontSize: '0.95rem', color: 'var(--success)' }}>Confirmed</h4>
              <ResponsiveTable
                caption="Confirmed Appointments"
                hideCaption
                columns={confirmedColumns}
                rows={confirmedAppointments}
                paginated
                defaultPageSize={8}
                emptyMessage="No confirmed appointments."
              />
            </div>
          )}

          <div
            className="booking-footer-bar"
            style={{ paddingBlockStart: '0.75rem', borderBlockStart: '1px solid var(--border-color)' }}
          >
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setError('');
                setStep(2);
              }}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Back</span>
            </button>

            <div style={{ display: 'flex', gap: '0.6rem' }}>
              {selectedSlots.length > 0 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting}
                  onClick={handleConfirmAllSlots}
                >
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{submitting ? 'Saving...' : 'Submit'}</span>
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={resetForNext}>
                  <CalendarCheck size={16} aria-hidden="true" />
                  <span>Done</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
