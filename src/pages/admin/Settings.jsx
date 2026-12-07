import { ShieldCheck } from 'lucide-react';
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

  return (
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
  );
}
