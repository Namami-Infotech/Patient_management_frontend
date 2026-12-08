import { useEffect, useState } from 'react';
import { CheckCircle2, Plus, ShieldCheck, Tags, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const RULES = [
  { label: 'Class Duration', value: '45 Minutes (Auto-calculated end time)' },
  { label: 'Session Plan', value: 'Admin assigns fixed session types & counts per patient' },
  { label: 'Specialist Matching', value: 'Only matching specialist doctors can be booked' },
  { label: 'Doctor Leave', value: 'Doctor-only direct leave blocks dates & restores patient quota' },
  { label: 'Patient Registration', value: 'Self Registration enabled' },
  { label: 'Conflict Protection', value: 'Doctor & Patient time overlap + leave checks in MySQL transactions' }
];

export default function SettingsPage() {
  const { user } = useAuth();
  const [sessionTypes, setSessionTypes] = useState([]);
  const [loadingTypes, setLoadingTypes] = useState(true);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadSessionTypes = async () => {
    try {
      const res = await api.listSessionTypes();
      setSessionTypes(res.sessionTypes || []);
    } catch (err) {
      setError(err.message || 'Failed to load session types');
    } finally {
      setLoadingTypes(false);
    }
  };

  useEffect(() => {
    loadSessionTypes();
  }, []);

  const handleAddSessionType = async (e) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setError('');
    setFeedback('');
    setAdding(true);
    try {
      const res = await api.createSessionType({ name: trimmed });
      setSessionTypes((prev) =>
        [...prev.filter((item) => item.id !== res.sessionType.id), res.sessionType].sort((a, b) =>
          a.name.localeCompare(b.name)
        )
      );
      setNewName('');
      setFeedback(`Added "${res.sessionType.name}" session type.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setAdding(false);
    }
  };

  const handleDeleteSessionType = async (st) => {
    setError('');
    setFeedback('');
    setDeletingId(st.id);
    try {
      await api.deleteSessionType(st.id);
      setSessionTypes((prev) => prev.filter((item) => item.id !== st.id));
      setFeedback(`Removed "${st.name}" session type.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="form-stack" style={{ gap: '1.25rem' }}>
      <section className="card" aria-labelledby="session-types-heading">
        <div className="card-header">
          <div>
            <h3 id="session-types-heading" style={{ fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Tags size={18} aria-hidden="true" />
              <span>Session Types &amp; Doctor Specializations</span>
            </h3>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBlockStart: '0.2rem' }}>
              Manage therapy session types here. Doctors and patient plans select from this list.
            </p>
          </div>
          <span className="badge badge-active">{sessionTypes.length} Active</span>
        </div>

        {error && (
          <div className="alert alert-error" role="alert" style={{ marginBlockEnd: '0.85rem' }}>
            <span>{error}</span>
          </div>
        )}

        {feedback && (
          <div className="alert alert-success" role="status" style={{ marginBlockEnd: '0.85rem' }}>
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{feedback}</span>
          </div>
        )}

        <form onSubmit={handleAddSessionType} className="toolbar" style={{ justifyContent: 'flex-start', gap: '0.6rem', marginBlockEnd: '1rem' }}>
          <input
            type="text"
            aria-label="New session type name"
            placeholder="Add session type / specialization (e.g. Physiotherapy)"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            style={{
              flex: '1 1 240px',
              minInlineSize: 0,
              minBlockSize: '40px',
              padding: '0.45rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid var(--border-input)',
              background: 'var(--bg-surface)',
              color: 'var(--text-primary)'
            }}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={adding || !newName.trim()}
          >
            <Plus size={16} aria-hidden="true" />
            <span>{adding ? 'Adding...' : 'Add Session Type'}</span>
          </button>
        </form>

        {loadingTypes ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>Loading session types...</p>
        ) : sessionTypes.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            No session types configured yet. Add one above.
          </p>
        ) : (
          <div className="settings-session-list">
            {sessionTypes.map((st) => (
              <div key={st.id} className="settings-session-item">
                <div>
                  <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>{st.name}</span>
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginInlineStart: '0.5rem' }}>
                    {st.duration_minutes || 45} min
                  </span>
                </div>
                <button
                  type="button"
                  className="icon-action-btn"
                  style={{ color: 'var(--danger)' }}
                  onClick={() => handleDeleteSessionType(st)}
                  disabled={deletingId === st.id}
                  aria-label={`Delete ${st.name}`}
                  title={`Delete ${st.name}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="dashboard-split">
        <section className="card" aria-labelledby="rules-heading">
          <div className="card-header">
            <h3 id="rules-heading" style={{ fontSize: '1.08rem' }}>
              Hospital Scheduling Policy
            </h3>
            <span className="badge badge-active">
              <ShieldCheck size={14} aria-hidden="true" />
              <span>Locked Policy</span>
            </span>
          </div>
          <dl style={{ margin: 0, display: 'grid', gap: '0.85rem' }}>
            {RULES.map((rule) => (
              <div
                key={rule.label}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  flexWrap: 'wrap',
                  paddingBlockEnd: '0.65rem',
                  borderBlockEnd: '1px solid var(--border-color)'
                }}
              >
                <dt style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>{rule.label}</dt>
                <dd style={{ margin: 0, fontWeight: 600, fontSize: '0.88rem', textAlign: 'end' }}>{rule.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="card" aria-labelledby="account-heading">
          <h3 id="account-heading" style={{ fontSize: '1.08rem', marginBlockEnd: '1rem' }}>
            Signed-in Account
          </h3>
          <dl style={{ margin: 0, display: 'grid', gap: '0.75rem', fontSize: '0.9rem' }}>
            <div>
              <dt style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Name</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{user?.name}</dd>
            </div>
            <div>
              <dt style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Email</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{user?.email || '—'}</dd>
            </div>
            <div>
              <dt style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Phone</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>{user?.phone}</dd>
            </div>
            <div>
              <dt style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Connection Mode</dt>
              <dd style={{ margin: 0, fontWeight: 600 }}>Live MySQL + Express Backend API</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
