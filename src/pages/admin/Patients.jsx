import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Minus,
  MoreVertical,
  Phone,
  Plus,
  Search,
  Stethoscope,
  User
} from 'lucide-react';
import { api } from '../../services/api';
import ModalDialog from '../../components/ModalDialog';
import ResponsiveTable from '../../components/ResponsiveTable';
import StatusBadge from '../../components/StatusBadge';
import { formatBookedDateTime, formatReadableDate, formatTime12h } from '../../utils/time';
import {
  applyEmailValidity,
  applyPhoneValidity,
  attachFormValidationHandlers,
  normalizePhone
} from '../../utils/formValidation';

const EMPTY_PATIENT_FORM = {
  name: '',
  phone: '',
  email: '',
  password: '',
  age: '',
  gender: 'male',
  address: ''
};

export default function PatientsPage() {
  const [patients, setPatients] = useState([]);
  const [sessionTypes, setSessionTypes] = useState([]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Row 3-dot dropdown popover
  const [openMenu, setOpenMenu] = useState(null); // { patient, top, left }

  // Modals
  const [profilePatient, setProfilePatient] = useState(null);
  const [profileAppointments, setProfileAppointments] = useState([]);
  const [loadingProfileAppts, setLoadingProfileAppts] = useState(false);

  const [assignPatient, setAssignPatient] = useState(null);
  const [selectedCounts, setSelectedCounts] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState(EMPTY_PATIENT_FORM);
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [addModalError, setAddModalError] = useState('');
  const [addingPatient, setAddingPatient] = useState(false);
  const addFormRef = useRef(null);
  const addPhoneRef = useRef(null);
  const addEmailRef = useRef(null);

  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (addOpen) {
      return attachFormValidationHandlers(addFormRef.current);
    }
  }, [addOpen]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadPatients = useCallback(async () => {
    try {
      const res = await api.listPatients({
        search: debouncedSearch,
        status: statusFilter
      });
      setPatients(res.patients || []);
    } catch (err) {
      setError(err.message);
    }
  }, [debouncedSearch, statusFilter]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  useEffect(() => {
    api
      .listSessionTypes()
      .then((res) => setSessionTypes(res.sessionTypes || []))
      .catch(() => { });
  }, []);

  useEffect(() => {
    if (!openMenu) return undefined;
    const closeMenu = () => setOpenMenu(null);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeMenu();
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const handleStatusChange = async (patientId, status) => {
    try {
      await api.updatePatientStatus(patientId, status);
      await loadPatients();
    } catch (err) {
      setError(err.message);
    }
  };

  const openAssignModal = (patient) => {
    setOpenMenu(null);
    setError('');
    setFeedback('');
    setSelectedCounts({});
    setAssignPatient(patient);
  };

  const openAddPatientModal = () => {
    setOpenMenu(null);
    setError('');
    setFeedback('');
    setAddModalError('');
    setAddForm(EMPTY_PATIENT_FORM);
    setShowAddPassword(false);
    setAddOpen(true);
  };

  const handleAddPhoneChange = (value) => {
    const cleaned = value.replace(/\D/g, '').slice(0, 10);
    setAddForm((prev) => ({ ...prev, phone: cleaned }));
    applyPhoneValidity(addPhoneRef.current, cleaned);
  };

  const handleAddEmailChange = (value) => {
    setAddForm((prev) => ({ ...prev, email: value }));
    applyEmailValidity(addEmailRef.current, value, true);
  };

  const handleAddPatientSubmit = async (e) => {
    e.preventDefault();
    setAddModalError('');
    applyPhoneValidity(addPhoneRef.current, addForm.phone);
    applyEmailValidity(addEmailRef.current, addForm.email, true);

    if (!addFormRef.current?.checkValidity()) {
      addFormRef.current?.querySelectorAll('input, select, textarea').forEach((el) => {
        el.dispatchEvent(new Event('invalid', { bubbles: false }));
      });
      addFormRef.current?.querySelector(':invalid')?.focus();
      return;
    }

    setAddingPatient(true);
    try {
      await api.registerPatient({
        name: addForm.name.trim(),
        phone: normalizePhone(addForm.phone),
        email: addForm.email.trim(),
        password: addForm.password,
        age: addForm.age ? Number(addForm.age) : null,
        gender: addForm.gender,
        address: addForm.address.trim()
      });
      const addedName = addForm.name.trim();
      setAddOpen(false);
      setAddForm(EMPTY_PATIENT_FORM);
      setFeedback(`Patient ${addedName} added.`);
      await loadPatients();
    } catch (err) {
      setAddModalError(err.message || 'Failed to add patient.');
    } finally {
      setAddingPatient(false);
    }
  };

  const openProfileModal = async (patient) => {
    setOpenMenu(null);
    setProfilePatient(patient);
    setProfileAppointments([]);
    setLoadingProfileAppts(true);
    try {
      const res = await api.listAppointments(patient.patient_id);
      setProfileAppointments(res.appointments || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingProfileAppts(false);
    }
  };

  const toggleType = (id) => {
    setSelectedCounts((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = 1;
      return next;
    });
  };

  const adjustCount = (id, delta) => {
    setSelectedCounts((prev) => {
      const cur = Number(prev[id] || 1);
      return { ...prev, [id]: Math.max(1, Math.min(60, cur + delta)) };
    });
  };

  const selectedEntries = Object.entries(selectedCounts).map(([id, count]) => {
    const st = sessionTypes.find((s) => Number(s.id) === Number(id));
    return {
      session_type_id: Number(id),
      name: st?.name || 'Session',
      total_sessions: Number(count)
    };
  });
  const totalSessionsSum = selectedEntries.reduce((sum, x) => sum + x.total_sessions, 0);

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignPatient) return;
    if (!selectedEntries.length) {
      setError('Select at least one session type.');
      return;
    }

    setError('');
    setFeedback('');
    setSubmitting(true);
    try {
      await api.createAppointmentPackage({
        patient_id: Number(assignPatient.patient_id),
        items: selectedEntries.map((x) => ({
          session_type_id: x.session_type_id,
          total_sessions: x.total_sessions
        }))
      });
      setFeedback(`Assigned ${totalSessionsSum} session(s) to ${assignPatient.name}.`);
      setAssignPatient(null);
      setSelectedCounts({});
      await loadPatients();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleRowMenu = (e, patient) => {
    e.stopPropagation();
    if (openMenu?.patient?.patient_id === patient.patient_id) {
      setOpenMenu(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 176;
    const left = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.right - menuWidth));
    const top = Math.min(window.innerHeight - 104, rect.bottom + 6);
    setOpenMenu({ patient, top, left });
  };

  const getInitials = (name) =>
    String(name || '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join('')
      .toUpperCase() || '?';

  const columns = [
    {
      key: 'name',
      label: 'Patient',
      icon: User,
      render: (r) => (
        <span className="table-user-cell">
          <span className="avatar-circle" style={{ inlineSize: '30px', blockSize: '30px', fontSize: '0.74rem' }} aria-hidden="true">
            {getInitials(r.name)}
          </span>
          <span>
            {r.name} <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({r.patient_code})</span>
          </span>
        </span>
      )
    },
    { key: 'phone', label: 'Phone', icon: Phone },
    { key: 'age', label: 'Age', icon: Calendar, render: (r) => r.age || '—' },
    {
      key: 'gender',
      label: 'Gender',
      icon: User,
      render: (r) => (r.gender ? `${r.gender.charAt(0).toUpperCase()}${r.gender.slice(1)}` : '—')
    },
    {
      key: 'session_summary',
      label: 'Sessions',
      icon: ClipboardList,
      render: (r) => {
        const s = r.session_summary;
        if (!s || !s.total_assigned) {
          return <span style={{ color: 'var(--text-muted)' }}>—</span>;
        }
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
            <span style={{ fontWeight: 600, fontSize: '0.84rem' }}>
              {s.total_remaining} / {s.total_assigned} left
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              {(s.items || [])
                .map((i) => `${i.session_type_name} ${i.remaining_sessions}/${i.total_sessions}`)
                .join(', ')}
            </span>
          </div>
        );
      }
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => {
        const isActive = r.status === 'active';
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <button
              type="button"
              className="icon-action-btn view"
              aria-label={`View profile for ${r.name}`}
              title="Profile"
              onClick={() => openProfileModal(r)}
            >
              <Eye size={16} aria-hidden="true" />
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${r.name}`}
              title={isActive ? 'Active (click to set inactive)' : 'Inactive (click to activate)'}
              className="status-switch"
              onClick={() => handleStatusChange(r.patient_id, isActive ? 'inactive' : 'active')}
            >
              <span className="status-switch-thumb" aria-hidden="true" />
            </button>

            <button
              type="button"
              className="icon-action-btn more"
              aria-label={`Actions for ${r.name}`}
              title="More"
              onClick={(e) => toggleRowMenu(e, r)}
            >
              <MoreVertical size={16} aria-hidden="true" />
            </button>
          </div>
        );
      }
    }
  ];

  const profileSummary = profilePatient?.session_summary;
  const assignSummary = assignPatient?.session_summary;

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
                  aria-label="Search patients"
                  placeholder="Search patient..."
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
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>

          <button type="button" className="btn btn-primary" onClick={openAddPatientModal}>
            <Plus size={16} aria-hidden="true" />
            <span>Add Patient</span>
          </button>
        </div>

        <ResponsiveTable
          caption="Registered Patients"
          hideCaption
          columns={columns}
          rows={patients}
          paginated
          defaultPageSize={10}
        />
      </div>

      {/* 3-dot Row Action Popover */}
      {openMenu && (
        <div
          className="row-menu-popover"
          style={{ insetBlockStart: `${openMenu.top}px`, insetInlineStart: `${openMenu.left}px` }}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" className="row-menu-item" onClick={() => openAssignModal(openMenu.patient)}>
            <ClipboardList size={15} aria-hidden="true" />
            <span>Assign Sessions</span>
          </button>
          <button type="button" className="row-menu-item" onClick={() => openProfileModal(openMenu.patient)}>
            <Eye size={15} aria-hidden="true" />
            <span>Profile</span>
          </button>
        </div>
      )}

      {/* Assign Sessions Modal (triggered from 3-dot menu) */}
      <ModalDialog
        open={Boolean(assignPatient)}
        title={assignPatient ? `Assign Sessions · ${assignPatient.name}` : 'Assign Sessions'}
        onClose={() => setAssignPatient(null)}
      >
        {assignPatient && (
          <div className="form-stack">
            {assignSummary?.has_active_plan ? (
              <>
                <div className="alert alert-info" style={{ margin: 0 }}>
                  <Lock size={18} aria-hidden="true" />
                  <div>
                    <strong>Active Plan ({assignSummary.total_remaining} left)</strong>
                    <div style={{ fontSize: '0.82rem', marginBlockStart: '0.15rem' }}>
                      Finish all sessions before reassigning.
                    </div>
                  </div>
                </div>

                <div className="form-stack" style={{ gap: '0.45rem' }}>
                  {(assignSummary.items || []).map((item) => {
                    const booked = Number(item.total_sessions) - Number(item.remaining_sessions);
                    return (
                      <div key={item.id} className="progress-session-row" style={{ cursor: 'default' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.session_type_name}</span>
                          <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                            {booked} / {item.total_sessions} booked
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setAssignPatient(null)}>
                    Close
                  </button>
                </div>
              </>
            ) : (
              <form onSubmit={handleAssignSubmit} className="form-stack">
                <div className="session-types-grid">
                  {sessionTypes.map((st) => {
                    const count = selectedCounts[st.id];
                    const isSelected = Boolean(count);
                    return (
                      <div key={st.id} className={`session-type-card${isSelected ? ' selected' : ''}`}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleType(st.id)}
                            style={{ inlineSize: '17px', blockSize: '17px', accentColor: 'var(--accent)' }}
                          />
                          <span style={{ fontWeight: 700, fontSize: '0.94rem' }}>{st.name}</span>
                        </label>

                        {isSelected && (
                          <div className="stepper-row">
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Count:</span>
                            <div className="stepper">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => adjustCount(st.id, -1)}
                                aria-label={`Decrease ${st.name}`}
                              >
                                <Minus size={14} aria-hidden="true" />
                              </button>
                              <input
                                type="number"
                                min={1}
                                max={60}
                                value={count}
                                onChange={(e) => {
                                  const val = Math.max(1, Math.min(60, Number(e.target.value || 1)));
                                  setSelectedCounts((prev) => ({ ...prev, [st.id]: val }));
                                }}
                              />
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => adjustCount(st.id, 1)}
                                aria-label={`Increase ${st.name}`}
                              >
                                <Plus size={14} aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {selectedEntries.length > 0 && (
                  <div className="alert alert-info" style={{ margin: 0 }}>
                    <span>
                      {selectedEntries.map((x) => `${x.name} (${x.total_sessions})`).join(' + ')} ={' '}
                      <strong>{totalSessionsSum} Sessions</strong>
                    </span>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setAssignPatient(null)}>
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={submitting || selectedEntries.length === 0}
                  >
                    {submitting ? 'Saving...' : 'Submit'}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </ModalDialog>

      {/* Patient Profile & Slot Details Modal */}
      <ModalDialog
        open={Boolean(profilePatient)}
        wide
        title={profilePatient ? `${profilePatient.name} (${profilePatient.patient_code})` : 'Profile'}
        onClose={() => setProfilePatient(null)}
      >
        {profilePatient && (
          <div className="form-stack">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.75rem',
                flexWrap: 'wrap',
                padding: '0.75rem 0.9rem',
                borderRadius: '8px',
                background: 'var(--bg-muted)',
                border: '1px solid var(--border-color)',
                fontSize: '0.84rem'
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                <div>
                  <strong>Phone:</strong> {profilePatient.phone} · <strong>Email:</strong>{' '}
                  {profilePatient.email || '—'}
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  <strong>Age / Gender:</strong> {profilePatient.age || '—'} / {profilePatient.gender || '—'}
                  {profilePatient.address ? ` · ${profilePatient.address}` : ''}
                </div>
              </div>
              <StatusBadge status={profilePatient.status} />
            </div>

            <div className="planner-kpis" style={{ marginBlockEnd: 0 }}>
              <div className="planner-kpi-box">
                <span className="planner-kpi-label">Left / Total</span>
                <strong className="planner-kpi-val" style={{ color: 'var(--accent)' }}>
                  {profileSummary?.total_remaining ?? 0} / {profileSummary?.total_assigned ?? 0}
                </strong>
              </div>
              <div className="planner-kpi-box">
                <span className="planner-kpi-label">Booked</span>
                <strong className="planner-kpi-val">{profileSummary?.total_booked ?? 0}</strong>
              </div>
              <div className="planner-kpi-box">
                <span className="planner-kpi-label">Completed</span>
                <strong className="planner-kpi-val" style={{ color: 'var(--success)' }}>
                  {profileSummary?.all_time_taken ?? 0}
                </strong>
              </div>
            </div>

            {profileSummary?.items?.length > 0 && (
              <div className="form-stack" style={{ gap: '0.45rem' }}>
                {profileSummary.items.map((item) => {
                  const booked = Number(item.total_sessions) - Number(item.remaining_sessions);
                  const pct = item.total_sessions ? Math.round((booked / item.total_sessions) * 100) : 0;
                  return (
                    <div key={item.id} className="progress-session-row" style={{ cursor: 'default' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{item.session_type_name}</span>
                        <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                          <strong>{item.remaining_sessions} / {item.total_sessions}</strong> left ({booked} booked)
                        </span>
                      </div>
                      <div className="progress-track" aria-hidden="true">
                        <div className="progress-fill" style={{ inlineSize: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="form-stack" style={{ gap: '0.5rem' }}>
              <h4 style={{ fontSize: '0.95rem' }}>Booked Slots &amp; Dates</h4>
              {loadingProfileAppts ? (
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>Loading slots...</p>
              ) : (
                <ResponsiveTable
                  caption="Patient Booked Slots"
                  hideCaption
                  defaultPageSize={5}
                  emptyMessage="No slots booked yet."
                  columns={[
                    {
                      key: 'appointment_date',
                      label: 'Date',
                      icon: Calendar,
                      render: (a) => formatReadableDate(a.appointment_date)
                    },
                    {
                      key: 'time',
                      label: 'Time (45m)',
                      icon: Clock,
                      render: (a) => `${formatTime12h(a.start_time)} – ${formatTime12h(a.end_time)}`
                    },
                    { key: 'session_type_name', label: 'Session', icon: ClipboardList },
                    {
                      key: 'doctor_name',
                      label: 'Doctor',
                      icon: Stethoscope,
                      render: (a) =>
                        `${a.doctor_name}${a.specialization ? ` (${a.specialization})` : ''}`
                    },
                    {
                      key: 'booked_at',
                      label: 'Booked On',
                      icon: Clock,
                      render: (a) => formatBookedDateTime(a.booked_at || a.created_at)
                    },
                    { key: 'status', label: 'Status', render: (a) => <StatusBadge status={a.status} /> },
                    { key: 'notes', label: 'Notes', icon: FileText, render: (a) => a.notes || '—' }
                  ]}
                  rows={profileAppointments}
                />
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              {profileSummary?.can_assign_new && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    const pat = profilePatient;
                    setProfilePatient(null);
                    openAssignModal(pat);
                  }}
                >
                  <ClipboardList size={14} aria-hidden="true" />
                  <span>Assign</span>
                </button>
              )}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setProfilePatient(null)}>
                Close
              </button>
            </div>
          </div>
        )}
      </ModalDialog>

      {/* Add New Patient Modal */}
      <ModalDialog
        open={addOpen}
        title="Add New Patient"
        onClose={() => !addingPatient && setAddOpen(false)}
      >
        <form ref={addFormRef} onSubmit={handleAddPatientSubmit} className="form-stack" noValidate>
          {addModalError && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{addModalError}</span>
            </div>
          )}

          <div className="field">
            <label htmlFor="add-pat-name">
              Patient Full Name <span aria-hidden="true">*</span>
            </label>
            <input
              id="add-pat-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              autoFocus
              data-error="add-pat-name-err"
              value={addForm.name}
              onChange={(e) => setAddForm((p) => ({ ...p, name: e.target.value }))}
            />
            <div id="add-pat-name-err" className="error-msg">
              Patient name is required.
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="add-pat-phone">
                Phone <span aria-hidden="true">*</span>
              </label>
              <span id="add-pat-phone-hint" className="hint">
                10 digits
              </span>
              <input
                ref={addPhoneRef}
                id="add-pat-phone"
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                maxLength={10}
                pattern="\d{10}"
                required
                aria-describedby="add-pat-phone-hint"
                data-error="add-pat-phone-err"
                value={addForm.phone}
                onChange={(e) => handleAddPhoneChange(e.target.value)}
              />
              <div id="add-pat-phone-err" className="error-msg">
                Please enter a valid 10-digit phone number.
              </div>
            </div>

            <div className="field">
              <label htmlFor="add-pat-email">
                Email <span aria-hidden="true">*</span>
              </label>
              <span id="add-pat-email-hint" className="hint">
                Format: you@example.com
              </span>
              <input
                ref={addEmailRef}
                id="add-pat-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                aria-describedby="add-pat-email-hint"
                data-error="add-pat-email-err"
                value={addForm.email}
                onChange={(e) => handleAddEmailChange(e.target.value)}
              />
              <div id="add-pat-email-err" className="error-msg">
                Enter an email in the format you@example.com.
              </div>
            </div>
          </div>

          <div className="field">
            <label htmlFor="add-pat-pass">
              Temporary Password <span aria-hidden="true">*</span>
            </label>
            <span id="add-pat-pass-hint" className="hint">
              At least 6 characters.
            </span>
            <div className="password-wrap">
              <input
                id="add-pat-pass"
                name="password"
                type={showAddPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required
                aria-describedby="add-pat-pass-hint"
                data-error="add-pat-pass-err"
                value={addForm.password}
                onChange={(e) => setAddForm((p) => ({ ...p, password: e.target.value }))}
              />
              <button
                type="button"
                className="password-toggle"
                aria-pressed={showAddPassword}
                aria-label={showAddPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowAddPassword((v) => !v)}
              >
                {showAddPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
            <div id="add-pat-pass-err" className="error-msg">
              Minimum 6 characters required.
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="add-pat-age">Age</label>
              <input
                id="add-pat-age"
                name="age"
                type="text"
                inputMode="numeric"
                pattern="\d{1,3}"
                maxLength={3}
                data-error="add-pat-age-err"
                value={addForm.age}
                onChange={(e) => setAddForm((p) => ({ ...p, age: e.target.value.replace(/\D/g, '').slice(0, 3) }))}
              />
              <div id="add-pat-age-err" className="error-msg">
                Enter a valid age.
              </div>
            </div>

            <div className="field">
              <label htmlFor="add-pat-gender">Gender</label>
              <select
                id="add-pat-gender"
                name="gender"
                value={addForm.gender}
                onChange={(e) => setAddForm((p) => ({ ...p, gender: e.target.value }))}
              >
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label htmlFor="add-pat-address">Address</label>
            <input
              id="add-pat-address"
              name="address"
              type="text"
              placeholder="Optional address"
              value={addForm.address}
              onChange={(e) => setAddForm((p) => ({ ...p, address: e.target.value }))}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={addingPatient}
              onClick={() => setAddOpen(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={addingPatient}>
              {addingPatient ? 'Adding...' : 'Add Patient'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
}
