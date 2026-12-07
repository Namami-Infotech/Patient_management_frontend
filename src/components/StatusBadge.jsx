import { CheckCircle2, Clock, RefreshCw, XCircle, AlertCircle, ShieldAlert } from 'lucide-react';

const CONFIG = {
  scheduled: { label: 'Scheduled', cls: 'badge-scheduled', Icon: Clock },
  completed: { label: 'Completed', cls: 'badge-completed', Icon: CheckCircle2 },
  approved: { label: 'Approved', cls: 'badge-approved', Icon: CheckCircle2 },
  active: { label: 'Active', cls: 'badge-active', Icon: CheckCircle2 },
  rescheduled: { label: 'Rescheduled', cls: 'badge-rescheduled', Icon: RefreshCw },
  pending: { label: 'Pending', cls: 'badge-pending', Icon: AlertCircle },
  cancelled: { label: 'Cancelled', cls: 'badge-cancelled', Icon: XCircle },
  rejected: { label: 'Rejected', cls: 'badge-rejected', Icon: XCircle },
  absent: { label: 'Absent', cls: 'badge-absent', Icon: ShieldAlert },
  blocked: { label: 'Blocked', cls: 'badge-blocked', Icon: ShieldAlert },
  inactive: { label: 'Inactive', cls: 'badge-inactive', Icon: AlertCircle }
};

export default function StatusBadge({ status }) {
  const normalized = String(status || 'pending').toLowerCase();
  const cfg = CONFIG[normalized] || { label: status, cls: 'badge-neutral', Icon: AlertCircle };
  const { Icon } = cfg;

  return (
    <span className={`badge ${cfg.cls}`}>
      <Icon size={13} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}
