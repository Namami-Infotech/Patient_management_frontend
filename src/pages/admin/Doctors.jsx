import { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Stethoscope,
  User,
  Users,
  X
} from 'lucide-react';
import { api } from '../../services/api';
import ModalDialog from '../../components/ModalDialog';
import ResponsiveTable from '../../components/ResponsiveTable';
import StatusBadge from '../../components/StatusBadge';
import {
  applyPhoneValidity,
  attachFormValidationHandlers,
  normalizePhone
} from '../../utils/formValidation';

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  specialization: '',
  qualification: '',
  experience_years: '0'
};

export default function DoctorsPage() {
  const [doctors, setDoctors] = useState([]);
  const [sessionTypes, setSessionTypes] = useState([]);
  const [newSpecName, setNewSpecName] = useState('');
  const [addingSpec, setAddingSpec] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [specFilter, setSpecFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState(null);
  const [viewingDoctor, setViewingDoctor] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const formRef = useRef(null);
  const phoneInputRef = useRef(null);

  const isEditing = Boolean(editingDoctor);

  const loadDoctors = async () => {
    try {
      const [docRes, stRes] = await Promise.all([api.listDoctors(), api.listSessionTypes()]);
      setDoctors(docRes.doctors || []);
      setSessionTypes(stRes.sessionTypes || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadDoctors();
  }, []);

  useEffect(() => {
    if (modalOpen) {
      return attachFormValidationHandlers(formRef.current);
    }
  }, [modalOpen, editingDoctor]);

  const openAddModal = () => {
    setEditingDoctor(null);
    setForm(EMPTY_FORM);
    setShowPassword(false);
    setModalError('');
    setModalOpen(true);
  };

  const openEditModal = (doc) => {
    setEditingDoctor(doc);
    setForm({
      name: doc.name || '',
      email: doc.email || '',
      phone: doc.phone || '',
      password: '',
      specialization: doc.specialization || '',
      qualification: doc.qualification || '',
      experience_years: String(doc.experience_years ?? 0)
    });
    setShowPassword(false);
    setModalError('');
    setModalOpen(true);
  };

  const hasSpecialization = (specName) => {
    const tokens = String(form.specialization || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return tokens.includes(specName.toLowerCase());
  };

  const toggleSpecialization = (specName) => {
    setForm((prev) => {
      const tokens = String(prev.specialization || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const exists = tokens.some((t) => t.toLowerCase() === specName.toLowerCase());
      const next = exists
        ? tokens.filter((t) => t.toLowerCase() !== specName.toLowerCase())
        : [...tokens, specName];
      return { ...prev, specialization: next.join(', ') };
    });
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingDoctor(null);
    setNewSpecName('');
    setShowPassword(false);
    setModalError('');
  };

  const handleAddSpecialization = async () => {
    const trimmed = newSpecName.trim();
    if (!trimmed) return;
    setModalError('');
    setAddingSpec(true);
    try {
      const existing = sessionTypes.find((s) => s.name.toLowerCase() === trimmed.toLowerCase());
      if (!existing) {
        const res = await api.createSessionType({ name: trimmed });
        setSessionTypes((prev) => [...prev, res.sessionType].sort((a, b) => a.name.localeCompare(b.name)));
      }
      if (!hasSpecialization(trimmed)) {
        toggleSpecialization(existing ? existing.name : trimmed);
      }
      setNewSpecName('');
    } catch (err) {
      setModalError(err.message);
    } finally {
      setAddingSpec(false);
    }
  };

  const handleDeleteSpecialization = async (st) => {
    setModalError('');
    try {
      await api.deleteSessionType(st.id);
      setSessionTypes((prev) => prev.filter((item) => item.id !== st.id));
      if (hasSpecialization(st.name)) {
        toggleSpecialization(st.name);
      }
    } catch (err) {
      setModalError(err.message);
    }
  };

  const handlePhoneChange = (value) => {
    const cleaned = value.replace(/\D/g, '').slice(0, 10);
    setForm((prev) => ({ ...prev, phone: cleaned }));
    applyPhoneValidity(phoneInputRef.current, cleaned);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setModalError('');

    applyPhoneValidity(phoneInputRef.current, form.phone);
    if (!formRef.current?.checkValidity()) {
      formRef.current?.querySelector(':invalid')?.focus();
      return;
    }

    setSaving(true);
    try {
      const normalizedPhone = normalizePhone(form.phone);
      if (isEditing) {
        const payload = {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: normalizedPhone,
          specialization: form.specialization.trim() || 'Behavioural',
          qualification: form.qualification.trim(),
          experience_years: Number(form.experience_years || 0)
        };
        if (form.password) {
          payload.password = form.password;
        }
        await api.updateDoctor(editingDoctor.doctor_id, payload);
      } else {
        await api.createDoctor({
          ...form,
          name: form.name.trim(),
          email: form.email.trim(),
          phone: normalizedPhone,
          specialization: form.specialization.trim() || 'Behavioural',
          experience_years: Number(form.experience_years || 0)
        });
      }
      closeModal();
      setForm(EMPTY_FORM);
      await loadDoctors();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (doc) => {
    const nextStatus = doc.status === 'active' ? 'inactive' : 'active';
    try {
      setError('');
      await api.updateDoctor(doc.doctor_id, { status: nextStatus });
      await loadDoctors();
    } catch (err) {
      setError(err.message);
    }
  };

  const allSpecializationOptions = Array.from(
    new Set([
      ...sessionTypes.map((st) => String(st.name || '').trim()),
      ...doctors.flatMap((d) =>
        String(d.specialization || '')
          .split(',')
          .map((s) => s.trim())
      )
    ].filter(Boolean))
  ).sort((a, b) => a.localeCompare(b));

  const filtered = doctors.filter((d) => {
    const matchesSearch = `${d.name} ${d.specialization} ${d.phone} ${d.email || ''}`
      .toLowerCase()
      .includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'all' || d.status === statusFilter;
    const docTokens = String(d.specialization || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const matchesSpec = specFilter === 'all' || docTokens.includes(specFilter.toLowerCase());
    return matchesSearch && matchesStatus && matchesSpec;
  });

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
      label: 'Name',
      icon: User,
      render: (r) => (
        <span className="table-user-cell">
          <span className="avatar-circle" style={{ inlineSize: '30px', blockSize: '30px', fontSize: '0.74rem' }} aria-hidden="true">
            {getInitials(r.name)}
          </span>
          <span>{r.name}</span>
        </span>
      )
    },
    { key: 'email', label: 'Email', icon: Mail, render: (r) => r.email || '—' },
    { key: 'phone', label: 'Phone', icon: Phone },
    { key: 'specialization', label: 'Specialization', icon: Stethoscope },
    { key: 'qualification', label: 'Qualification', icon: GraduationCap, render: (r) => r.qualification || '—' },
    { key: 'experience_years', label: 'Exp', icon: Clock, render: (r) => `${r.experience_years || 0} yrs` },
    { key: 'active_patients', label: 'Patients', icon: Users, render: (r) => r.active_patients ?? 0 },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => {
        const isActive = r.status === 'active';
        return (
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'nowrap', alignItems: 'center' }}>
            <button
              type="button"
              className="icon-action-btn view"
              onClick={() => setViewingDoctor(r)}
              aria-label={`View profile for ${r.name}`}
              title="View profile"
            >
              <Eye size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-action-btn edit"
              onClick={() => openEditModal(r)}
              aria-label={`Edit ${r.name}`}
              title="Edit doctor"
            >
              <Pencil size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={isActive}
              aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${r.name}`}
              title={isActive ? 'Active (click to deactivate)' : 'Inactive (click to activate)'}
              className="status-switch"
              onClick={() => toggleStatus(r)}
            >
              <span className="status-switch-thumb" aria-hidden="true" />
            </button>
          </div>
        );
      }
    }
  ];

  return (
    <>
      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}

      <div className="card admin-fill-card">
        <div className="toolbar" style={{ marginBlockEnd: '0.9rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', flex: '1 1 320px' }}>
            <search style={{ flex: '1 1 240px', maxInlineSize: '340px' }}>
              <div style={{ position: 'relative' }}>
                <Search size={15} aria-hidden="true" style={{ position: 'absolute', insetInlineStart: '0.75rem', insetBlockStart: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="search"
                  aria-label="Search doctors"
                  placeholder="Search doctor..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ inlineSize: '100%', minBlockSize: '38px', paddingInline: '2.2rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                />
              </div>
            </search>

            <select
              aria-label="Filter by specialization"
              value={specFilter}
              onChange={(e) => setSpecFilter(e.target.value)}
              style={{ minBlockSize: '38px', padding: '0.25rem 0.65rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-surface)', fontSize: '0.84rem' }}
            >
              <option value="all">All Specializations</option>
              {allSpecializationOptions.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ minBlockSize: '38px', padding: '0.25rem 0.65rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-surface)', fontSize: '0.84rem' }}
            >
              <option value="all">All Status</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive Only</option>
            </select>
          </div>

          <button type="button" className="btn btn-primary" onClick={openAddModal}>
            <Plus size={16} aria-hidden="true" />
            <span>Add Doctor</span>
          </button>
        </div>

        <ResponsiveTable
          caption="Registered Therapy Doctors"
          hideCaption
          columns={columns}
          rows={filtered}
          paginated
          defaultPageSize={10}
        />
      </div>

      <ModalDialog
        open={modalOpen}
        title={isEditing ? 'Edit Doctor' : 'Add New Doctor'}
        onClose={closeModal}
      >
        <form
          key={editingDoctor ? `edit-${editingDoctor.doctor_id}` : 'create'}
          ref={formRef}
          onSubmit={handleSubmit}
          className="form-stack"
          noValidate
        >
          {modalError && (
            <div className="alert alert-error" role="alert">
              <span>{modalError}</span>
            </div>
          )}

          <div className="field">
            <label htmlFor="doc-name">
              Doctor Full Name <span aria-hidden="true">*</span>
            </label>
            <input
              id="doc-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              autoFocus
              data-error="doc-name-err"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <div id="doc-name-err" className="error-msg">
              Doctor name is required.
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="doc-phone">
                Phone <span aria-hidden="true">*</span>
              </label>
              <span id="doc-phone-hint" className="hint">
                10 digits
              </span>
              <input
                ref={phoneInputRef}
                id="doc-phone"
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                maxLength={10}
                pattern="\d{10}"
                required
                aria-describedby="doc-phone-hint"
                data-error="doc-phone-err"
                value={form.phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
              />
              <div id="doc-phone-err" className="error-msg">
                Please enter a valid 10-digit phone number.
              </div>
            </div>

            <div className="field">
              <label htmlFor="doc-email">Email</label>
              <span id="doc-email-hint" className="hint">
                Optional (format: you@example.com)
              </span>
              <input
                id="doc-email"
                name="email"
                type="email"
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="doc-email-hint"
                data-error="doc-email-err"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
              <div id="doc-email-err" className="error-msg">
                Enter an email in the format you@example.com.
              </div>
            </div>
          </div>

          <div className="field">
            <label htmlFor="doc-pass">
              {isEditing ? 'New Password (optional)' : 'Temporary Password'}{' '}
              {!isEditing && <span aria-hidden="true">*</span>}
            </label>
            <span id="doc-pass-hint" className="hint">
              {isEditing ? 'Leave blank to keep current password (min 6 characters).' : 'At least 6 characters.'}
            </span>
            <div className="password-wrap">
              <input
                id="doc-pass"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={6}
                required={!isEditing}
                aria-describedby="doc-pass-hint"
                data-error="doc-pass-err"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button
                type="button"
                className="password-toggle"
                aria-pressed={showPassword}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
            <div id="doc-pass-err" className="error-msg">
              Minimum 6 characters required.
            </div>
          </div>

          <fieldset style={{ border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.85rem' }}>
            <legend style={{ fontWeight: 600, fontSize: '0.85rem', paddingInline: '0.35rem' }}>
              Specializations (saved to Doctor Profile)
            </legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBlockStart: '0.25rem' }}>
              {sessionTypes.map((st) => {
                const checked = hasSpecialization(st.name);
                return (
                  <span
                    key={st.id}
                    className={`spec-chip${checked ? ' selected' : ''}`}
                  >
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSpecialization(st.name)}
                        style={{ accentColor: 'var(--accent)' }}
                      />
                      <span>{st.name}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => handleDeleteSpecialization(st)}
                      aria-label={`Remove ${st.name}`}
                      title={`Remove ${st.name}`}
                      style={{
                        border: 0,
                        background: 'transparent',
                        color: 'var(--text-muted)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '0.1rem',
                        cursor: 'pointer'
                      }}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </span>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginBlockStart: '0.75rem', alignItems: 'center' }}>
              <input
                type="text"
                aria-label="Add new specialization"
                placeholder="Add more specialization (e.g. Physiotherapy)"
                value={newSpecName}
                onChange={(e) => setNewSpecName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSpecialization();
                  }
                }}
                style={{
                  flex: 1,
                  minBlockSize: '38px',
                  padding: '0.4rem 0.7rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-input)'
                }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddSpecialization}
                disabled={addingSpec || !newSpecName.trim()}
              >
                <Plus size={14} aria-hidden="true" />
                <span>{addingSpec ? 'Adding...' : 'Add'}</span>
              </button>
            </div>
          </fieldset>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="doc-spec">Specialization</label>
              <input
                id="doc-spec"
                name="specialization"
                type="text"
                placeholder="e.g. Behavioural, Meditation, Yoga"
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="doc-qual">Qualification</label>
              <input
                id="doc-qual"
                name="qualification"
                type="text"
                value={form.qualification}
                onChange={(e) => setForm({ ...form, qualification: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="doc-exp">Experience (Years)</label>
            <input
              id="doc-exp"
              name="experience_years"
              type="text"
              inputMode="numeric"
              pattern="\d{1,2}"
              data-error="doc-exp-err"
              value={form.experience_years}
              onChange={(e) => setForm({ ...form, experience_years: e.target.value })}
            />
            <div id="doc-exp-err" className="error-msg">
              Enter experience in whole years (0–99).
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginBlockStart: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={closeModal}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : isEditing ? 'Save Changes' : 'Create Doctor'}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Doctor Profile Modal */}
      <ModalDialog
        open={Boolean(viewingDoctor)}
        title={viewingDoctor ? `${viewingDoctor.name} — Profile` : 'Doctor Profile'}
        onClose={() => setViewingDoctor(null)}
      >
        {viewingDoctor && (
          <div className="form-stack">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span className="avatar-circle" aria-hidden="true">
                  {String(viewingDoctor.name || '')
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join('')
                    .toUpperCase()}
                </span>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '1rem' }}>{viewingDoctor.name}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {viewingDoctor.qualification || 'Specialist'} · {viewingDoctor.experience_years || 0} yrs exp
                  </div>
                </div>
              </div>
              <StatusBadge status={viewingDoctor.status} />
            </div>

            <div className="detail-grid-2">
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Phone</div>
                <strong>{viewingDoctor.phone || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Email</div>
                <strong>{viewingDoctor.email || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Specialization</div>
                <strong>{viewingDoctor.specialization || '—'}</strong>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Active Patients</div>
                <strong>{viewingDoctor.active_patients ?? 0}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const doc = viewingDoctor;
                  setViewingDoctor(null);
                  openEditModal(doc);
                }}
              >
                <Pencil size={14} aria-hidden="true" />
                <span>Edit</span>
              </button>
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
