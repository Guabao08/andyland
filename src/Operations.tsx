import { CirclePause, CirclePlay, LockKeyhole, ShieldCheck } from 'lucide-react';
import { api } from './api';
import { ActionFeedback, Badge, Empty, PageHeading, dateTime, money, useAction } from './ui';
import type { AppState } from './types';

export function PauseControl({ state, refresh, compact = false }: { state: AppState; refresh: () => Promise<void>; compact?: boolean }) {
  const action = useAction();
  return <div className={compact ? 'compact-pause' : 'pause-control'}><button className={`button ${compact ? 'rail-pause' : 'secondary'}`} disabled={action.busy} onClick={() => void action.run(async () => { await api('/api/settings', 'PATCH', { paused: !state.settings.paused }); await refresh(); }, state.settings.paused ? 'Local pause lifted. Authorized research can continue; outreach remains disabled.' : 'Local operations paused. No new paid research requests will start; submitted calls may finish and be billed. Manual review remains available.')}>
    {state.settings.paused ? <CirclePlay size={17} aria-hidden="true" /> : <CirclePause size={17} aria-hidden="true" />}{action.busy ? 'Saving…' : state.settings.paused ? 'Resume local operations' : 'Pause local operations'}
  </button><ActionFeedback action={action} /></div>;
}

export function AuditTrail({ events, compact = false }: { events: AppState['events']; compact?: boolean }) {
  const visible = compact ? events.slice(0, 5) : events;
  return visible.length ? <ol className="audit-list">{visible.map((event) => <li key={event.id}><span className="audit-dot" aria-hidden="true" /><div><p>{event.message}</p><div className="audit-meta"><time dateTime={event.createdAt}>{dateTime(event.createdAt)}</time>{!compact && <span>{event.kind}</span>}</div></div></li>)}</ol> : <Empty title="A quiet, honest timeline">Saved actions will appear here. No simulated agent activity, background work, or successful integrations are being claimed.</Empty>;
}

export function Operations({ state, refresh }: { state: AppState; refresh: () => Promise<void> }) {
  return <>
    <PageHeading title="Operations & guardrails">Know what is saved, what is blocked, and what still needs your decision.</PageHeading>
    <div className="operations-grid"><section className="panel operations-control"><div className="panel-heading"><h2>Local control</h2><Badge tone={state.settings.paused ? 'attention' : ''}>{state.settings.paused ? 'Paused' : 'Founder-controlled'}</Badge></div><h3>{state.settings.paused ? 'The pause gate is closed.' : 'You are at the controls.'}</h3><p>Pause blocks new paid requests from the research-only worker. A submitted request may finish and be billed. Manual record review and fictional demo records remain available. Outreach and live sending remain disabled.</p><PauseControl state={state} refresh={refresh} /><div className="local-status"><span className="status-dot" /><span>Local workspace connected</span></div><p className="small muted">This computer must be running for local research and the interface to be available. It is not production client hosting.</p></section>
    <section className="panel budget-panel"><div className="panel-heading"><h2>Budget, without make-believe</h2><Badge>USD</Badge></div><dl className="budget-ledger"><div><dt>Recorded spend / usage estimate</dt><dd>{money(state.spend.actual)}</dd></div><div><dt>Reserved commitments</dt><dd>{money(state.spend.reserved)}</dd></div><div><dt>Monthly AI ceiling</dt><dd>{money(state.settings.aiCap)}</dd></div><div><dt>Monthly total ceiling</dt><dd>{money(state.settings.totalCap)}</dd></div></dl><p className="small muted">Includes research usage estimates, full-held conservative allocations for closed unknown-outcome incidents, and held reservations—not an exact provider invoice. Research enforces local run and monthly limits before new calls; these do not replace provider billing controls. Other configured ceilings remain planning guardrails.</p></section></div>
    <section className="panel readiness-panel"><div className="panel-heading"><div><h2>External action gates</h2><p>Not ready is an instruction—not an invitation to bypass a gate.</p></div><LockKeyhole size={22} aria-hidden="true" /></div><ul className="readiness-list">{state.readiness.map((gate) => <li key={gate.id}><ShieldCheck size={18} aria-hidden="true" /><span>{gate.label}</span><Badge tone={gate.ready ? 'positive' : 'attention'}>{gate.ready ? 'Evidence verified' : 'Not configured'}</Badge></li>)}</ul><p className="gate-footnote">No switch here can manufacture readiness. Sender permission, domain authentication, postal address, agreement, payment route, and independent production hosting require actual evidence and founder approval. A reviewed draft cannot trigger an external action.</p></section>
    <section className="panel audit-panel"><div className="panel-heading"><div><h2>Activity ledger</h2><p>Real saved changes, newest first.</p></div><Badge>{state.events.length} events</Badge></div><AuditTrail events={state.events} /></section>
  </>;
}
