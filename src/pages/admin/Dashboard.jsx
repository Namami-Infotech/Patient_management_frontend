import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarOff,
  Check,
  CheckCircle2,
  Clock,
  MessageCircle,
  Phone,
  Search,
  Stethoscope,
  Users,
  X
} from 'lucide-react';
import { api } from '../../services/api';
import {
  formatBookedDateTime,
  formatReadableDate,
  formatTime12h,
  isPastSlot,
  timesOverlap,
  todayISO
} from '../../utils/time';
import ModalDialog from '../../components/ModalDialog';
import StatusBadge from '../../components/StatusBadge';

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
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

function normalizeTelHref(phone) {
  const cleaned = String(phone || '').replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
}

function buildWhatsAppUrl(phone, session) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const waDigits = digits.length === 10 ? `91${digits}` : digits.replace(/^0+/, '');
  const text = session
    ? `Hello ${session.patient_name}, reminder for your ${session.therapy_name} session with ${session.doctor_name} on ${formatReadableDate(session.session_date)} at ${formatTime12h(session.start_time)}.`
    : '';
  return `https://wa.me/${waDigits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [date, setDate] = useState(todayISO());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSession, setSelectedSession] = useState(null);

  // Patient booking mode state
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [activePackage, setActivePackage] = useState(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [noPlanMessage, setNoPlanMessage] = useState('');
  const [activeSessionTypeId, setActiveSessionTypeId] = useState(null);
  const [plannerData, setPlannerData] = useState(null);
  const [loadingPlanner, setLoadingPlanner] = useState(false);

  // Quick booking modal state (when patient is already selected in toolbar)
  const [bookSlotModal, setBookSlotModal] = useState(null);
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);

  // Doctor-slot quick booking modal state (from overview "Available" button)
  const [doctorSlotModal, setDoctorSlotModal] = useState(null);
  const [doctorModalPatients, setDoctorModalPatients] = useState([]);
  const [loadingDoctorPatients, setLoadingDoctorPatients] = useState(false);
  const [doctorPatientSearch, setDoctorPatientSearch] = useState('');
  const [selectedModalPatientId, setSelectedModalPatientId] = useState('');
  const [selectedModalSessionTypeId, setSelectedModalSessionTypeId] = useState('');
  const [doctorModalNotes, setDoctorModalNotes] = useState('');
  const [doctorModalError, setDoctorModalError] = useState('');
  const [doctorModalSubmitting, setDoctorModalSubmitting] = useState(false);
  const doctorModalReqRef = useRef(0);

  const loadDashboard = useCallback(async (targetDate) => {
    const res = await api.getAdminDashboard(targetDate);
    setData(res);
    return res;
  }, []);

  useEffect(() => {
    let active = true;
    loadDashboard(date).catch((err) => {
      if (active) setError(err.message);
    });
    return () => {
      active = false;
    };
  }, [date, loadDashboard]);

  const loadPatientPlan = useCallback(async (patientId, preferredTypeId = null) => {
    if (!patientId) {
      setActivePackage(null);
      setActiveSessionTypeId(null);
      setNoPlanMessage('');
      setPlannerData(null);
      return null;
    }

    setLoadingPlan(true);
    setNoPlanMessage('');
    try {
      const pkgRes = await api.listAppointmentPackages(patientId);
      const rawPackages = pkgRes.packages || [];
      const activePkg = findActivePackage(rawPackages);
      if (!activePkg) {
        setActivePackage(null);
        setActiveSessionTypeId(null);
        setPlannerData(null);
        setNoPlanMessage(
          rawPackages.length > 0
            ? 'All assigned sessions for this patient are booked.'
            : 'No active session plan assigned for this patient.'
        );
        return null;
      }

      setActivePackage(activePkg);
      const items = activePkg.items || [];
      const kept = preferredTypeId
        ? items.find((i) => Number(i.session_type_id) === Number(preferredTypeId) && Number(i.remaining_sessions) > 0)
        : null;
      const firstOpen = kept || items.find((i) => Number(i.remaining_sessions) > 0) || items[0];
      setActiveSessionTypeId(firstOpen?.session_type_id || null);
      return activePkg;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoadingPlan(false);
    }
  }, []);

  useEffect(() => {
    setError('');
    setFeedback('');
    loadPatientPlan(selectedPatientId);
  }, [selectedPatientId, loadPatientPlan]);

  const loadPlanner = useCallback(async (sessionTypeId, targetDate, patientId) => {
    if (!patientId || !sessionTypeId || !targetDate) {
      setPlannerData(null);
      return;
    }
    setLoadingPlanner(true);
    try {
      const res = await api.getAppointmentPlanner({
        session_type_id: sessionTypeId,
        show_all: false,
        patient_id: patientId,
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
    if (!selectedPatientId || !activePackage || !activeSessionTypeId) {
      setPlannerData(null);
      return;
    }
    loadPlanner(activeSessionTypeId, date, selectedPatientId);
  }, [selectedPatientId, activePackage?.id, activeSessionTypeId, date, loadPlanner]);

  const kpis = data?.kpis || { totalDoctors: 0, totalPatients: 0, todaysClasses: 0, pendingLeaves: 0 };
  const allDoctors = data?.doctors || [];
  const allPatients = data?.patients || [];
  const slots = data?.slots || [];
  const leaveSet = new Set(data?.doctorLeaveIds || []);
  const allSessions = data?.todaySessions || [];
  const today = todayISO();
  const isPastDate = date < today;

  const isBookingMode = Boolean(selectedPatientId);
  const planItems = activePackage?.items || [];
  const activePlanItem =
    planItems.find((i) => Number(i.session_type_id) === Number(activeSessionTypeId)) || null;
  const selectedPatient = allPatients.find((p) => String(p.patient_id) === String(selectedPatientId)) || null;

  const q = searchQuery.trim().toLowerCase();

  const sessionMatchesQuery = (s) =>
    !q ||
    String(s.doctor_name || '').toLowerCase().includes(q) ||
    String(s.doctor_specialization || '').toLowerCase().includes(q) ||
    String(s.patient_name || '').toLowerCase().includes(q) ||
    String(s.patient_code || '').toLowerCase().includes(q) ||
    String(s.therapy_name || '').toLowerCase().includes(q);

  const doctorMatchesQuery = (d) =>
    !q ||
    String(d.name || '').toLowerCase().includes(q) ||
    String(d.specialization || '').toLowerCase().includes(q);

  const visibleSessions = q ? allSessions.filter(sessionMatchesQuery) : allSessions;

  const baseDoctors = isBookingMode ? plannerData?.doctors || [] : allDoctors;
  const visibleDoctors = q
    ? baseDoctors.filter(
      (d) =>
        doctorMatchesQuery(d) ||
        (!isBookingMode && visibleSessions.some((s) => Number(s.doctor_id) === Number(d.doctor_id)))
    )
    : baseDoctors;

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    if (!bookSlotModal || !activePlanItem || !selectedPatientId) return;

    setBookingSubmitting(true);
    setError('');
    setFeedback('');
    try {
      await api.bookAppointmentSlot({
        package_item_id: activePlanItem.id,
        session_type_id: activePlanItem.session_type_id,
        doctor_id: Number(bookSlotModal.doctor.doctor_id),
        patient_id: Number(selectedPatientId),
        appointment_date: date,
        start_time: bookSlotModal.start_time,
        notes: bookingNotes.trim() || null
      });

      const bookedInfo = `${activePlanItem.session_type_name} booked with ${bookSlotModal.doctor.name} (${formatTime12h(bookSlotModal.start_time)})`;
      setBookSlotModal(null);
      setBookingNotes('');
      setFeedback(bookedInfo);

      await loadDashboard(date);
      const refreshedPkg = await loadPatientPlan(selectedPatientId, activePlanItem.session_type_id);
      const nextItem =
        refreshedPkg?.items?.find(
          (i) => Number(i.session_type_id) === Number(activePlanItem.session_type_id) && Number(i.remaining_sessions) > 0
        ) || refreshedPkg?.items?.find((i) => Number(i.remaining_sessions) > 0);
      if (refreshedPkg && nextItem) {
        await loadPlanner(nextItem.session_type_id, date, selectedPatientId);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBookingSubmitting(false);
    }
  };

  const openDoctorSlotModal = async (doc, slot) => {
    const reqId = ++doctorModalReqRef.current;
    setError('');
    setFeedback('');
    setDoctorSlotModal({ doctor: doc, start_time: slot.start_time, end_time: slot.end_time });
    setDoctorModalPatients([]);
    setLoadingDoctorPatients(true);
    setDoctorPatientSearch('');
    setSelectedModalPatientId('');
    setSelectedModalSessionTypeId('');
    setDoctorModalNotes('');
    setDoctorModalError('');

    try {
      const res = await api.listPatients({ status: 'active' });
      if (doctorModalReqRef.current !== reqId) return;

      const docSpecs = String(doc.specialization || '')
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);

      const eligible = (res.patients || [])
        .map((p) => {
          const remainingItems = (p.session_summary?.items || []).filter(
            (item) => Number(item.remaining_sessions || 0) > 0
          );
          const matchingItems =
            docSpecs.length > 0
              ? remainingItems.filter((item) =>
                  docSpecs.includes(String(item.session_type_name || '').trim().toLowerCase())
                )
              : remainingItems;

          if (matchingItems.length === 0) return null;

          const conflictSession = allSessions.find(
            (s) =>
              Number(s.patient_id) === Number(p.patient_id) &&
              ['scheduled', 'completed'].includes(s.status) &&
              timesOverlap(slot.start_time, slot.end_time, s.start_time, s.end_time)
          );

          return {
            ...p,
            matchingItems,
            conflictSession: conflictSession || null
          };
        })
        .filter(Boolean);

      setDoctorModalPatients(eligible);
    } catch (err) {
      if (doctorModalReqRef.current === reqId) {
        setDoctorModalError(err.message);
      }
    } finally {
      if (doctorModalReqRef.current === reqId) {
        setLoadingDoctorPatients(false);
      }
    }
  };

  const selectedModalPatient =
    doctorModalPatients.find((p) => String(p.patient_id) === String(selectedModalPatientId)) || null;
  const selectedModalItem =
    selectedModalPatient?.matchingItems?.find(
      (i) => Number(i.session_type_id) === Number(selectedModalSessionTypeId)
    ) ||
    selectedModalPatient?.matchingItems?.[0] ||
    null;

  const modalSearchQ = doctorPatientSearch.trim().toLowerCase();
  const filteredModalPatients = modalSearchQ
    ? doctorModalPatients.filter(
        (p) =>
          String(p.name || '').toLowerCase().includes(modalSearchQ) ||
          String(p.patient_code || '').toLowerCase().includes(modalSearchQ) ||
          String(p.phone || '').toLowerCase().includes(modalSearchQ) ||
          p.matchingItems.some((i) => String(i.session_type_name || '').toLowerCase().includes(modalSearchQ))
      )
    : doctorModalPatients;

  const handleConfirmDoctorSlotBooking = async (e) => {
    e.preventDefault();
    if (!doctorSlotModal || !selectedModalPatient || !selectedModalItem) return;

    setDoctorModalSubmitting(true);
    setDoctorModalError('');
    setError('');
    setFeedback('');

    try {
      const pkgRes = await api.listAppointmentPackages(selectedModalPatient.patient_id);
      const activePkg = findActivePackage(pkgRes.packages || []);
      const pkgItem = activePkg?.items?.find(
        (i) =>
          Number(i.session_type_id) === Number(selectedModalItem.session_type_id) &&
          Number(i.remaining_sessions || 0) > 0
      );

      if (!pkgItem) {
        setDoctorModalError(
          `No remaining ${selectedModalItem.session_type_name} sessions found for ${selectedModalPatient.name}.`
        );
        return;
      }

      await api.bookAppointmentSlot({
        package_item_id: pkgItem.id,
        session_type_id: pkgItem.session_type_id,
        doctor_id: Number(doctorSlotModal.doctor.doctor_id),
        patient_id: Number(selectedModalPatient.patient_id),
        appointment_date: date,
        start_time: doctorSlotModal.start_time,
        notes: doctorModalNotes.trim() || null
      });

      const bookedInfo = `${pkgItem.session_type_name} booked for ${selectedModalPatient.name} with ${doctorSlotModal.doctor.name} (${formatTime12h(doctorSlotModal.start_time)})`;
      setDoctorSlotModal(null);
      setFeedback(bookedInfo);
      await loadDashboard(date);
    } catch (err) {
      setDoctorModalError(err.message);
    } finally {
      setDoctorModalSubmitting(false);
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
      <section className="kpi-grid" aria-label="Key metrics">
        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Doctors</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {kpis.totalDoctors}
            </div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', inlineSize: '36px', blockSize: '36px' }}>
            <Stethoscope size={18} aria-hidden="true" />
          </div>
        </article>

        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Patients</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {kpis.totalPatients}
            </div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--mint-soft)', color: '#0f766e', inlineSize: '36px', blockSize: '36px' }}>
            <Users size={18} aria-hidden="true" />
          </div>
        </article>

        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Sessions</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {visibleSessions.length}
            </div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', inlineSize: '36px', blockSize: '36px' }}>
            <Clock size={18} aria-hidden="true" />
          </div>
        </article>

        <article className="card kpi-card" style={{ padding: '0.8rem 1rem' }}>
          <div>
            <div className="kpi-label">Doctor Leaves</div>
            <div className="kpi-value" style={{ fontSize: '1.45rem', marginBlock: '0.1rem' }}>
              {kpis.pendingLeaves}
            </div>
          </div>
          <div className="kpi-icon" style={{ background: 'var(--warning-soft)', color: 'var(--warning)', inlineSize: '36px', blockSize: '36px' }}>
            <CalendarOff size={18} aria-hidden="true" />
          </div>
        </article>
      </section>

      {/* Full-Width Calendar Card with unified Today + Date + Search + Patient Select + Legend */}
      <section className="card admin-fill-card" aria-label="Doctor schedule matrix">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            flexWrap: 'wrap',
            marginBlockEnd: isBookingMode ? '0.55rem' : '0.75rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${date === today ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setDate(today)}
            >
              Today
            </button>

            <input
              id="dash-date"
              aria-label="Schedule date"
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

            <div className="dash-patient-picker">
              <select
                id="dash-patient-select"
                className="dash-toolbar-select"
                aria-label="Select patient to book appointment"
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                style={{
                  minBlockSize: '36px',
                  padding: '0.2rem 0.6rem',
                  borderRadius: '8px',
                  border: `1px solid ${isBookingMode ? 'var(--accent)' : 'var(--border-color)'}`,
                  fontSize: '0.84rem',
                  fontWeight: isBookingMode ? 600 : 400,
                  background: isBookingMode ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: 'var(--text-primary)'
                }}
              >
                <option value="">Select Patient (Book)...</option>
                {allPatients.map((p) => (
                  <option key={p.patient_id} value={p.patient_id}>
                    {p.name} ({p.patient_code})
                  </option>
                ))}
              </select>

              {isBookingMode && (
                <button
                  type="button"
                  className="btn btn-secondary btn-icon"
                  aria-label="Clear selected patient"
                  title="Clear patient"
                  onClick={() => setSelectedPatientId('')}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div
              className="planner-legend"
              style={{ marginBlockStart: 0, paddingBlockStart: 0, borderBlockStart: 0, gap: '0.7rem', fontSize: '0.78rem' }}
            >
              <span className="planner-legend-item">
                <span className="legend-dot available" aria-hidden="true" />
                <span>Available</span>
              </span>
              <span className="planner-legend-item">
                <span className="legend-dot booked" aria-hidden="true" />
                <span>Booked</span>
              </span>
              {isBookingMode && (
                <span className="planner-legend-item">
                  <span className="legend-dot conflict" aria-hidden="true" />
                  <span>Overlap</span>
                </span>
              )}
              <span className="planner-legend-item">
                <span className="legend-dot leave" aria-hidden="true" />
                <span>Leave</span>
              </span>
            </div>

            <div className="dash-toolbar-search">
              <Search
                size={15}
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  insetInlineStart: '0.65rem',
                  insetBlockStart: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)'
                }}
              />
              <input
                type="search"
                aria-label="Search doctor or patient"
                placeholder="Search doctor or patient..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  inlineSize: '100%',
                  minBlockSize: '36px',
                  paddingInlineStart: '2rem',
                  paddingInlineEnd: '0.65rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  fontSize: '0.84rem',
                  background: 'var(--bg-surface)'
                }}
              />
            </div>
          </div>
        </div>

        {/* Selected Patient Specialization Filter Strip */}
        {isBookingMode && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.65rem',
              flexWrap: 'wrap',
              padding: '0.45rem 0.75rem',
              marginBlockEnd: '0.65rem',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-muted)',
              border: '1px solid var(--border-color)'
            }}
          >
            {loadingPlan ? (
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Loading patient session plan...</span>
            ) : !activePackage ? (
              <span style={{ fontSize: '0.82rem', color: 'var(--warning)', fontWeight: 500 }}>
                {selectedPatient ? `${selectedPatient.name} (${selectedPatient.patient_code}): ` : ''}
                {noPlanMessage || 'No active session plan assigned. Assign sessions in Patients first.'}
              </span>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {selectedPatient?.name || activePackage.patient_name}
                  </span>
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
                            gap: '0.4rem',
                            padding: '0.28rem 0.65rem'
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
                </div>

                {isPastDate && (
                  <span style={{ fontSize: '0.76rem', color: 'var(--warning)', fontWeight: 600 }}>
                    Select today or a future date to book
                  </span>
                )}
              </>
            )}
          </div>
        )}

        {isBookingMode && loadingPlan ? (
          <p style={{ color: 'var(--text-muted)', paddingBlock: '1rem' }}>Loading patient plan...</p>
        ) : isBookingMode && !activePackage ? (
          <div className="alert alert-info" style={{ marginBlockStart: '0.25rem' }}>
            <Stethoscope size={16} aria-hidden="true" />
            <span>{noPlanMessage || 'No active session plan assigned for this patient.'}</span>
          </div>
        ) : isBookingMode && loadingPlanner ? (
          <p style={{ color: 'var(--text-muted)', paddingBlock: '1rem' }}>Loading matching doctors...</p>
        ) : visibleDoctors.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', paddingBlock: '1rem' }}>
            {isBookingMode
              ? `No ${activePlanItem?.session_type_name || ''} specialist doctors available.`
              : 'No matching doctors or bookings.'}
          </p>
        ) : (
          <div className="planner-matrix-wrap" tabIndex={0} role="region" aria-label="Doctor schedule calendar">
            <table className="planner-matrix">
              <thead>
                <tr>
                  <th scope="col" className="planner-time-col">
                    Time
                  </th>
                  {visibleDoctors.map((doc) => (
                    <th key={doc.doctor_id} scope="col">
                      <div className="doc-col-head">
                        <span
                          className="avatar-circle"
                          style={{ inlineSize: '30px', blockSize: '30px', fontSize: '0.74rem' }}
                          aria-hidden="true"
                        >
                          {getInitials(doc.name)}
                        </span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{doc.name}</div>
                          <div style={{ fontSize: '0.7rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                            {doc.specialization || 'General'}
                          </div>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(isBookingMode && plannerData?.rows ? plannerData.rows : slots).map((slot) => (
                  <tr key={slot.start_time}>
                    <th scope="row" className="planner-time-col">
                      {formatTime12h(slot.start_time)} – {formatTime12h(slot.end_time)}
                    </th>
                    {visibleDoctors.map((doc) => {
                      if (isBookingMode && plannerData?.rows) {
                        const cell = slot.cells?.[doc.doctor_id];
                        const availability = cell?.availability;
                        const bookedSession =
                          allSessions.find(
                            (s) =>
                              Number(s.doctor_id) === Number(doc.doctor_id) &&
                              ['scheduled', 'completed'].includes(s.status) &&
                              timesOverlap(slot.start_time, slot.end_time, s.start_time, s.end_time)
                          ) ||
                          allSessions.find(
                            (s) =>
                              Number(s.doctor_id) === Number(doc.doctor_id) &&
                              Number(s.patient_id) === Number(selectedPatientId) &&
                              s.status === 'absent' &&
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

                        if (bookedSession) {
                          const cellClass =
                            bookedSession.status === 'completed'
                              ? 'visited'
                              : bookedSession.status === 'absent'
                                ? 'absent'
                                : 'booked';
                          const statusTag =
                            bookedSession.status === 'completed'
                              ? ' · Visited'
                              : bookedSession.status === 'absent'
                                ? ' · Absent'
                                : '';
                          return (
                            <td key={doc.doctor_id}>
                              <button
                                type="button"
                                className={`planner-cell-btn ${cellClass}`}
                                title={cell?.reason || 'View details'}
                                onClick={() => setSelectedSession(bookedSession)}
                              >
                                <span style={{ fontWeight: 700, fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                                  {bookedSession.patient_name}{' '}
                                  <span style={{ fontWeight: 500, opacity: 0.85 }}>
                                    ({bookedSession.therapy_name}){statusTag}
                                  </span>
                                </span>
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
                        if (slotPassed && (availability === 'available' || availability === 'past')) {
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
                            <span className={`planner-cell-btn ${cellClass}`} title={cell?.reason || cell?.label}>
                              {cell?.label || 'Busy'}
                            </span>
                          </td>
                        );
                      }

                      const bookedSession = visibleSessions.find(
                        (s) =>
                          Number(s.doctor_id) === Number(doc.doctor_id) &&
                          timesOverlap(slot.start_time, slot.end_time, s.start_time, s.end_time)
                      );

                      if (bookedSession) {
                        const overviewClass =
                          bookedSession.status === 'completed'
                            ? 'visited'
                            : bookedSession.status === 'absent'
                              ? 'absent'
                              : 'booked';
                        const overviewTag =
                          bookedSession.status === 'completed'
                            ? ' · Visited'
                            : bookedSession.status === 'absent'
                              ? ' · Absent'
                              : '';
                        return (
                          <td key={doc.doctor_id}>
                            <button
                              type="button"
                              className={`planner-cell-btn ${overviewClass}`}
                              title="View details"
                              onClick={() => setSelectedSession(bookedSession)}
                            >
                              <span style={{ fontWeight: 700, fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                                {bookedSession.patient_name}{' '}
                                <span style={{ fontWeight: 500, opacity: 0.85 }}>
                                  ({bookedSession.therapy_name}){overviewTag}
                                </span>
                              </span>
                            </button>
                          </td>
                        );
                      }

                      if (leaveSet.has(doc.doctor_id)) {
                        return (
                          <td key={doc.doctor_id}>
                            <span className="planner-cell-btn leave">On Leave</span>
                          </td>
                        );
                      }

                      if (isPastSlot(date, slot.start_time)) {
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

                      return (
                        <td key={doc.doctor_id}>
                          <button
                            type="button"
                            className="planner-cell-btn available"
                            title={`Book appointment with ${doc.name} (${formatTime12h(slot.start_time)})`}
                            onClick={() => openDoctorSlotModal(doc, slot)}
                          >
                            <CheckCircle2 size={14} aria-hidden="true" style={{ marginInlineEnd: '0.3rem' }} />
                            <span>Available</span>
                          </button>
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

      {/* Popup Modal: Select Patient for Doctor Slot (Overview Available Click) */}
      <ModalDialog
        open={Boolean(doctorSlotModal)}
        wide
        title={doctorSlotModal ? `Book with ${doctorSlotModal.doctor.name}` : 'Book Appointment'}
        onClose={() => !doctorModalSubmitting && setDoctorSlotModal(null)}
      >
        {doctorSlotModal && (
          <form onSubmit={handleConfirmDoctorSlotBooking} className="form-stack">
            <div className="alert alert-info" style={{ margin: 0 }}>
              <div style={{ fontSize: '0.86rem' }}>
                <div>
                  <strong>{doctorSlotModal.doctor.name}</strong> ({doctorSlotModal.doctor.specialization || 'General'})
                </div>
                <div style={{ marginBlockStart: '0.2rem' }}>
                  {formatReadableDate(date)} · {formatTime12h(doctorSlotModal.start_time)} –{' '}
                  {formatTime12h(doctorSlotModal.end_time)}
                </div>
              </div>
            </div>

            {doctorModalError && (
              <div className="alert alert-error" role="alert" style={{ margin: 0, padding: '0.5rem 0.75rem' }}>
                <AlertCircle size={15} aria-hidden="true" />
                <span>{doctorModalError}</span>
              </div>
            )}

            {loadingDoctorPatients ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem', paddingBlock: '0.5rem' }}>
                Loading matching patients...
              </p>
            ) : doctorModalPatients.length === 0 ? (
              <div className="alert alert-info" style={{ margin: 0 }}>
                <Users size={16} aria-hidden="true" />
                <span>
                  No patients have pending{' '}
                  {doctorSlotModal.doctor.specialization
                    ? `${doctorSlotModal.doctor.specialization} `
                    : ''}
                  sessions to book.
                </span>
              </div>
            ) : (
              <>
                <div style={{ position: 'relative' }}>
                  <Search
                    size={15}
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      insetInlineStart: '0.7rem',
                      insetBlockStart: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)'
                    }}
                  />
                  <input
                    type="search"
                    aria-label="Search matching patients"
                    placeholder="Search patient by name, code, or session..."
                    value={doctorPatientSearch}
                    onChange={(e) => setDoctorPatientSearch(e.target.value)}
                    style={{
                      inlineSize: '100%',
                      minBlockSize: '36px',
                      paddingInlineStart: '2.1rem',
                      paddingInlineEnd: '0.75rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                      fontSize: '0.84rem'
                    }}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                    maxBlockSize: '230px',
                    overflowY: 'auto',
                    paddingInlineEnd: '0.15rem'
                  }}
                >
                  {filteredModalPatients.length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', margin: 0 }}>
                      No matching patients found.
                    </p>
                  ) : (
                    filteredModalPatients.map((p) => {
                      const isSelected = String(p.patient_id) === String(selectedModalPatientId);
                      const isConflicted = Boolean(p.conflictSession);
                      return (
                        <button
                          key={p.patient_id}
                          type="button"
                          disabled={isConflicted}
                          className={`progress-session-row${isSelected ? ' active' : ''}`}
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.6rem',
                            opacity: isConflicted ? 0.55 : 1,
                            cursor: isConflicted ? 'not-allowed' : 'pointer'
                          }}
                          onClick={() => {
                            setDoctorModalError('');
                            setSelectedModalPatientId(String(p.patient_id));
                            setSelectedModalSessionTypeId(String(p.matchingItems[0]?.session_type_id || ''));
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
                            <span
                              className="avatar-circle"
                              style={{ inlineSize: '30px', blockSize: '30px', fontSize: '0.72rem', flexShrink: 0 }}
                              aria-hidden="true"
                            >
                              {getInitials(p.name)}
                            </span>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                                {p.name}{' '}
                                <span style={{ fontWeight: 500, color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                                  ({p.patient_code})
                                </span>
                              </div>
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                {p.matchingItems
                                  .map((i) => `${i.session_type_name}: ${i.remaining_sessions}/${i.total_sessions} left`)
                                  .join(' · ')}
                              </div>
                            </div>
                          </div>

                          {isConflicted ? (
                            <span
                              style={{
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                color: '#dc2626',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              Busy ({p.conflictSession.doctor_name})
                            </span>
                          ) : isSelected ? (
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                fontSize: '0.76rem',
                                fontWeight: 700,
                                color: 'var(--accent)',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              <Check size={14} aria-hidden="true" />
                              <span>Selected</span>
                            </span>
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>

                {selectedModalPatient && selectedModalPatient.matchingItems.length > 1 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                      Select Session Type
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                      {selectedModalPatient.matchingItems.map((item) => {
                        const isTypeActive =
                          Number(item.session_type_id) === Number(selectedModalItem?.session_type_id);
                        return (
                          <button
                            key={item.session_type_id}
                            type="button"
                            className={`session-filter-pill${isTypeActive ? ' active' : ''}`}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: '0.4rem',
                              padding: '0.3rem 0.65rem'
                            }}
                            onClick={() => setSelectedModalSessionTypeId(String(item.session_type_id))}
                          >
                            <span style={{ fontWeight: 700, fontSize: '0.8rem' }}>{item.session_type_name}</span>
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              {item.remaining_sessions}/{item.total_sessions} left
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selectedModalPatient && (
                  <div className="field">
                    <label htmlFor="doc-slot-appt-notes">Notes</label>
                    <input
                      id="doc-slot-appt-notes"
                      type="text"
                      placeholder="Optional note"
                      value={doctorModalNotes}
                      onChange={(e) => setDoctorModalNotes(e.target.value)}
                    />
                  </div>
                )}
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={doctorModalSubmitting}
                onClick={() => setDoctorSlotModal(null)}
              >
                Cancel
              </button>
              {doctorModalPatients.length > 0 && (
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={doctorModalSubmitting || !selectedModalPatient || !selectedModalItem}
                >
                  {doctorModalSubmitting ? 'Booking...' : 'Confirm Booking'}
                </button>
              )}
            </div>
          </form>
        )}
      </ModalDialog>

      {/* Popup Modal: Quick Book Slot from Dashboard */}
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
                  <strong>{selectedPatient?.name || activePackage?.patient_name}</strong> ·{' '}
                  {activePlanItem.session_type_name} ({activePlanItem.remaining_sessions} left)
                </div>
                <div style={{ marginBlockStart: '0.2rem' }}>
                  <strong>{bookSlotModal.doctor.name}</strong> ({bookSlotModal.doctor.specialization || 'General'})
                </div>
                <div style={{ marginBlockStart: '0.2rem' }}>
                  {formatReadableDate(date)} · {formatTime12h(bookSlotModal.start_time)} –{' '}
                  {formatTime12h(bookSlotModal.end_time)}
                </div>
              </div>
            </div>

            <div className="field">
              <label htmlFor="dash-appt-notes">Notes</label>
              <input
                id="dash-appt-notes"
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

      {/* Popup Modal: Slot & Patient Details */}
      <ModalDialog
        open={Boolean(selectedSession)}
        title="Appointment Details"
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
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Patient</div>
                <strong>
                  {selectedSession.patient_name} ({selectedSession.patient_code})
                </strong>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {selectedSession.patient_phone}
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

            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              <div>
                <strong>Email:</strong> {selectedSession.patient_email || '—'} · <strong>Age / Gender:</strong>{' '}
                {selectedSession.patient_age || '—'} / {selectedSession.patient_gender || '—'}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                {normalizeTelHref(selectedSession.patient_phone) && (
                  <>
                    <a
                      href={normalizeTelHref(selectedSession.patient_phone)}
                      className="btn btn-secondary btn-sm"
                      title={`Call ${selectedSession.patient_phone}`}
                    >
                      <Phone size={14} aria-hidden="true" />
                      <span>Call</span>
                    </a>
                    <a
                      href={buildWhatsAppUrl(selectedSession.patient_phone, selectedSession)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm"
                      style={{
                        background: '#e9f7ef',
                        borderColor: '#bbf7d0',
                        color: '#15803d'
                      }}
                      title={`Message ${selectedSession.patient_name} on WhatsApp`}
                    >
                      <MessageCircle size={14} aria-hidden="true" />
                      <span>WhatsApp</span>
                    </a>
                  </>
                )}
              </div>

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
