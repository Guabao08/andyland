import { useState, type ReactNode } from 'react';
import { AlertCircle, ArrowRight, Check, Inbox } from 'lucide-react';

export function ErrorNotice({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="notice error" role="alert"><AlertCircle size={18} aria-hidden="true" /><div><strong>Something needs attention</strong><p>{message}</p>{retry && <button className="text-button" onClick={retry}>Try again <ArrowRight size={14} aria-hidden="true" /></button>}</div></div>;
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return <div className="empty"><Inbox size={28} strokeWidth={1.5} aria-hidden="true" /><h3>{title}</h3><p>{children}</p></div>;
}

export function Badge({ children, tone = '' }: { children: ReactNode; tone?: string }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}

export type ActionState = {
  busy: boolean;
  error: string;
  success: string;
  run: (work: () => Promise<void>, message?: string) => Promise<void>;
  clear: () => void;
};

export function useAction(): ActionState {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const run = async (work: () => Promise<void>, message = '') => {
    if (busy) return;
    setBusy(true); setError(''); setSuccess('');
    try { await work(); setSuccess(message); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this change. Try again.'); }
    finally { setBusy(false); }
  };
  return { busy, error, success, run, clear: () => { setError(''); setSuccess(''); } };
}

export function ActionFeedback({ action }: { action: ActionState }) {
  return <>{action.error && <ErrorNotice message={action.error} />}{action.success && <p className="success-message" role="status"><Check size={16} aria-hidden="true" />{action.success}</p>}</>;
}
export function dateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function money(value: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: value % 1 === 0 ? 0 : 2 }).format(value);
}

export function PageHeading({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{children}</p></div>{action}</div>;
}
