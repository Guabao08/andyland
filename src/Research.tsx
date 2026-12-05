import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, CirclePause, CirclePlay, Copy, RefreshCw, ShieldCheck } from 'lucide-react';
import { RESEARCH_DEFAULT_RUN_BUDGET, type ResearchCandidate, type ResearchRun, type ResearchRunStatus, type ResearchStatus } from '../shared/research';
import { RESEARCH_PROVIDERS } from '../shared/research-provider';
import { api } from './api';
import { ActionFeedback, Badge, Empty, ErrorNotice, dateTime, money, useAction } from './ui';

const runLabels: Record<ResearchRunStatus, string> = {
  queued: 'Queued', running: 'Researching', paused: 'Run paused', completed: 'Completed',
  budget_exhausted: 'Budget reached', failed: 'Stopped after error', needs_review: 'Unknown result · review required',
};

function publicUrl(value: string) {
  try { const url = new URL(value); return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined; }
  catch { return undefined; }
}

export function Research({ refreshWorkspace, operationsPaused }: { refreshWorkspace: () => Promise<void>; operationsPaused: boolean }) {
  const [status, setStatus] = useState<ResearchStatus | null>(null);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [budget, setBudget] = useState(String(RESEARCH_DEFAULT_RUN_BUDGET));
  const [limit, setLimit] = useState('10');
  const [authorized, setAuthorized] = useState(false);
  const request = useRef(0);
  const action = useAction();
  const copyAction = useAction();
  const load = useCallback(async () => {
    const current = ++request.current;
    setChecking(true);
    try {
      const next = await api<ResearchStatus>('/api/research');
      if (current === request.current) { setStatus(next); setError(''); }
    } catch (cause) {
      if (current === request.current) setError(cause instanceof Error ? cause.message : 'Research status could not be loaded. Recheck the local connection.');
    } finally { if (current === request.current) setChecking(false); }
  }, []);
  useEffect(() => {
    void load();
    return () => { request.current += 1; };
  }, [load, operationsPaused]);
  const polling = Boolean(status && (status.scheduled || status.runs.some((run) => run.status === 'queued' || run.status === 'running')));
  useEffect(() => {
    if (!polling) return;
    const timer = window.setInterval(() => { void load(); }, 10000);
    return () => window.clearInterval(timer);
  }, [load, polling]);

  const changed = async () => { await load(); await refreshWorkspace(); };
  const active = status?.runs.some((run) => ['queued', 'running', 'paused'].includes(run.status));
  const unknown = status?.runs.some((run) => run.status === 'needs_review');
  const pilotFull = Boolean(status && status.pilotCount >= status.pilotLimit);
  const paused = operationsPaused || status?.paused;
  const blocked = !status?.provider.configured || paused || active || unknown || pilotFull;
  const setupCommand = `OAKSPAN_RESEARCH_PROVIDER=${status?.provider.id ?? 'anthropic'} npm run setup:research`;
  const start = (event: FormEvent) => {
    event.preventDefault();
    if (!authorized || blocked) return;
    void action.run(async () => {
      await api('/api/research/runs', 'POST', { budgetUsd: Number(budget), maxCandidates: Number(limit) });
      setAuthorized(false);
      await changed();
    }, 'Research run queued. No contact or qualification is authorized.');
  };

  return <section className="panel research-panel" aria-labelledby="research-heading">
    <div className="panel-heading"><div><h2 id="research-heading">Research-only worker</h2><p>Public roofing websites near Durham, NC. Evidence first; founder review next.</p></div><Badge>No outreach</Badge></div>
    <div className="research-body">
      <p className="research-boundary"><ShieldCheck size={18} aria-hidden="true" /><span>Find estimate-request friction, save sources and uncertainty, then stop. No emails collected, no contact, no automatic qualification.</span></p>
      {error && <ErrorNotice message={`${error}${status ? ' The visible research status may be out of date.' : ''}`} retry={() => void load()} />}
      {!status && !error && <p role="status">Loading saved research status…</p>}
      <div className="research-connection">
        <div><h3>{status ? `${status.provider.name} provider setup` : 'Local provider setup'}</h3><p>{status ? status.provider.configured ? `Credential available from ${status.provider.source === 'keychain' ? 'macOS Keychain' : 'the local environment'}.` : `No local ${status.provider.name} credential found. Research cannot start.` : 'Provider status not yet available.'}</p>
          <p className="small muted">Run this in your own terminal, from the Oakspan project folder. Never paste an API key into this app or chat.</p></div>
        <div className="research-command"><code>{setupCommand}</code><button type="button" className="button secondary" disabled={copyAction.busy} onClick={() => void copyAction.run(async () => {
          if (!navigator.clipboard) throw new Error('Clipboard is unavailable. Select and copy the setup command above.');
          await navigator.clipboard.writeText(setupCommand);
        }, 'Setup command copied. Run it in your local terminal.')}><Copy size={15} aria-hidden="true" />Copy command</button></div>
        <ActionFeedback action={copyAction} />
        <div className="button-row"><button type="button" className="button secondary" disabled={checking} onClick={() => void load()}><RefreshCw size={15} aria-hidden="true" />{checking ? 'Checking…' : 'Recheck local setup'}</button><span className="small muted">Status checks make no paid request. A configured credential has not been verified for paid API access.</span></div>
        {status && <p className="small muted research-provider">{status.provider.name} · {status.provider.model} · {status.provider.storage}</p>}
        <p className="small muted">Anthropic is the default. OpenAI requires restarting Oakspan with OAKSPAN_RESEARCH_PROVIDER=openai; it is never a paid fallback. Provider changes disable daily scheduling and close prior-provider run authorizations. Existing costs and unresolved liabilities remain.</p>
      </div>
      {status && <>
        <dl className="research-budget" aria-label="Research spending"><div><dt>Estimated used · {status.spend.month} UTC</dt><dd>{money(status.spend.actual)}</dd></div><div><dt>Held for submitted / unknown calls</dt><dd>{money(status.spend.reserved)}</dd></div><div><dt>Monthly research ceiling</dt><dd>{money(status.spend.monthlyCap)}</dd></div><div><dt>Pilot candidates saved</dt><dd>{status.pilotCount} / {status.pilotLimit}</dd></div></dl>
        <p className="small muted">Used spend includes provider-usage estimates for search and tokens, plus full-held conservative allocations for closed unknown-outcome incidents—not an exact invoice. Each call reserves $1 before submission. Unknown calls keep their reservation until the founder investigates and records the entire held amount as conservatively charged. Rejected candidates still count toward the total pilot of 10.</p>
        <div className="research-controls">
          <form className="research-start" onSubmit={start}>
            <h3>Authorize one bounded run</h3>
            <fieldset disabled={action.busy || Boolean(blocked)}>
              <div className="form-grid"><label>Maximum candidates<input type="number" required min="1" max="10" step="1" value={limit} onChange={(event) => setLimit(event.target.value)} /></label><label>Run budget · USD<input type="number" required min="1" max="5" step="0.01" value={budget} onChange={(event) => setBudget(event.target.value)} /></label></div>
              <label className="check-label research-authorization"><input type="checkbox" required checked={authorized} onChange={(event) => setAuthorized(event.target.checked)} /><span>I authorize paid {status.provider.name} public-web research up to {money(Number(budget) || 0)} for this run. No outreach is permitted.</span></label>
              <button className="button primary" type="submit" disabled={!authorized}>{action.busy ? 'Saving…' : 'Start authorized research'}<ArrowRight size={16} aria-hidden="true" /></button>
            </fieldset>
            {blocked && <p className="research-blocked" role="status">{unknown ? 'An earlier call has an unknown outcome. New work is blocked; do not retry it.' : pilotFull ? 'The 10-candidate pilot is complete. Review the saved candidates; rejection does not refill the pilot.' : paused ? 'Local operations are paused. Lift the global pause before authorizing research.' : active ? 'An existing run is queued, working, or paused. Review its status below before starting another.' : 'Complete local provider setup, then recheck to enable research.'}</p>}
          </form>
          <div className="research-schedule"><h3>Optional daily cycle</h3><label className="check-label"><input type="checkbox" checked={status.scheduled} disabled={action.busy || (!status.scheduled && (!status.provider.configured || Boolean(paused) || Boolean(unknown) || pilotFull))} onChange={(event) => {
            const enabled = event.target.checked;
            void action.run(async () => { await api('/api/research/schedule', 'PATCH', { enabled }); await changed(); }, enabled ? 'Daily research authorized. The total pilot limit remains 10 candidates.' : 'Daily research disabled. An already-submitted request may still finish.');
          }} /><span>Authorize daily {status.provider.name} research, up to $3 per run</span></label><p>Off unless you opt in. Stops at 10 unique candidates in total, including accepted and rejected records. No catch-up bursts. This computer and the local server must be running.</p><p className="small muted">{status.scheduled ? status.nextRunAt ? `Next scheduled check: ${dateTime(status.nextRunAt)}.` : 'Daily cycle enabled; waiting for the next eligible check.' : 'Daily cycle is off.'} Pause does not revoke the schedule; turn it off here to remove that authorization.</p></div>
        </div>
        <ActionFeedback action={action} />
        <div className="research-section-heading"><h3>Run history</h3><span className="small muted">{polling ? 'Checks for saved changes every 10 seconds' : 'No active research polling'}</span></div>
        {status.runs.length ? <ul className="research-run-list">{status.runs.map((run) => <RunRecord key={run.id} run={run} paused={Boolean(paused)} busy={action.busy} change={(command, notes) => void action.run(async () => { await api(`/api/research/runs/${encodeURIComponent(run.id)}/${command}`, 'POST', command === 'resolve' ? { notes } : {}); await changed(); }, command === 'resolve' ? 'Incident closed at its full held cost as a conservative allocation, not invoice-confirmed spend. No request was retried; daily research remains off.' : command === 'pause' ? 'Run paused. A submitted request may finish and be billed; no new request will start.' : 'Run resumed within its original authorization.')} />)}</ul> : <Empty title="No research runs yet">Setup alone never starts paid work. Authorize a bounded run when you are ready.</Empty>}
        <div className="research-section-heading"><div><h3>Founder review queue</h3><p className="small muted">Verify local fit, the actual observation, and source confidence. Accept saves an unqualified, discovered prospect without an email.</p></div><Badge>{status.candidates.filter((candidate) => candidate.status === 'pending').length} awaiting review</Badge></div>
        {status.candidates.length ? <ul className="research-candidates">{[...status.candidates].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending')).map((candidate) => <CandidateRecord key={candidate.id} candidate={candidate} changed={changed} />)}</ul> : <Empty title="No candidates saved">Real, sourced observations will appear here after research. Nothing is added to prospect journeys until you accept it.</Empty>}
      </>}
    </div>
  </section>;
}

function RunRecord({ run, paused, busy, change }: { run: ResearchRun; paused: boolean; busy: boolean; change: (command: 'pause' | 'resume' | 'resolve', notes?: string) => void }) {
  const [incidentNotes, setIncidentNotes] = useState('');
  const [incidentConfirmed, setIncidentConfirmed] = useState(false);
  const canPause = run.status === 'queued' || run.status === 'running';
  return <li>
    <div className="research-run-heading"><div><Badge tone={run.status === 'needs_review' || run.status === 'failed' ? 'danger' : run.status === 'completed' ? 'positive' : 'attention'}>{runLabels[run.status]}</Badge><time dateTime={run.createdAt}>{dateTime(run.createdAt)}</time></div>{(canPause || run.status === 'paused') && <button type="button" className="button secondary" disabled={busy || (!canPause && paused)} onClick={() => change(canPause ? 'pause' : 'resume')}>{canPause ? <CirclePause size={16} aria-hidden="true" /> : <CirclePlay size={16} aria-hidden="true" />}{canPause ? 'Pause run' : 'Resume run'}</button>}</div>
    <p className="preserve">{run.message}</p>
    <p className="small muted">{RESEARCH_PROVIDERS[run.provider].name} · {run.model} · {run.candidateCount} / {run.maxCandidates} candidates · {run.calls} calls · {money(run.spentUsd)} estimated / conservatively allocated + {money(run.reservedUsd)} held · {money(run.budgetUsd)} authorized</p>
    {run.status === 'needs_review' && <>
      <p className="danger-text">A submitted call may have been billed. Resume and automatic retries are blocked. Investigate provider usage and the local incident before closing it.</p>
      <form className="research-review" onSubmit={(event) => {
        event.preventDefault();
        if (incidentConfirmed && incidentNotes.trim()) change('resolve', incidentNotes.trim());
      }}><fieldset disabled={busy}>
        <p><strong>Full held amount: {money(run.reservedUsd)}</strong></p>
        <p className="small muted">Closing moves this entire amount from held to conservatively recorded spend. No unknown budget is freed. This is not invoice-confirmed spending; the run closes without retry and the daily schedule stays off.</p>
        <label>Incident investigation notes · required<textarea required maxLength={1000} value={incidentNotes} onChange={(event) => setIncidentNotes(event.target.value)} placeholder="Record what you investigated in provider usage and the local incident, what remains unknown, and why you are closing it at the full held amount." /></label>
        <label className="check-label research-authorization"><input type="checkbox" required checked={incidentConfirmed} onChange={(event) => setIncidentConfirmed(event.target.checked)} /><span>I investigated this incident and accept the full held amount as conservatively charged. No request will be retried.</span></label>
        <button type="submit" className="button secondary" disabled={!incidentConfirmed || !incidentNotes.trim()}>{busy ? 'Saving…' : 'Close incident at full held cost'}</button>
      </fieldset></form>
    </>}
    {canPause && <p className="small muted">Pause prevents new paid requests. An already-submitted call may finish and be billed.</p>}
  </li>;
}

function CandidateRecord({ candidate, changed }: { candidate: ResearchCandidate; changed: () => Promise<void> }) {
  const [notes, setNotes] = useState('');
  const [decision, setDecision] = useState<'accept' | 'reject'>('accept');
  const action = useAction();
  const website = publicUrl(candidate.website);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void action.run(async () => {
      await api(`/api/research/candidates/${encodeURIComponent(candidate.id)}/${decision}`, 'POST', { notes: notes.trim() });
      await changed();
    }, decision === 'accept' ? 'Accepted as a discovered prospect. No contact or qualification occurred.' : 'Candidate rejected. Its research history and pilot slot are retained.');
  };
  return <li className="research-candidate"><div className="research-candidate-heading"><div><h4>{candidate.name}</h4><p>{candidate.locality}</p>{website ? <a href={website} target="_blank" rel="noopener noreferrer">{candidate.website}<span className="sr-only"> (opens in a new tab)</span></a> : <span>{candidate.website}</span>}</div><Badge tone={candidate.status === 'accepted' ? 'positive' : candidate.status === 'pending' ? 'attention' : ''}>{candidate.status === 'pending' ? 'Needs founder review' : candidate.status === 'accepted' ? 'Accepted · discovered only' : 'Rejected'}</Badge></div>
    <div className="research-observation"><h5>Estimate-request observation</h5><p className="preserve">{candidate.observation}</p><ul className="research-sources" aria-label={`Sources for ${candidate.name}`}>{candidate.sources.map((source, index) => {
      const href = publicUrl(source.url);
      return <li key={`${source.url}-${index}`}>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{source.title || source.url}<span className="sr-only"> (opens in a new tab)</span><small>{source.url}</small></a> : <span>{source.title} · {source.url}</span>}</li>;
    })}</ul><h5>Uncertainty & limits</h5><p className="preserve">{candidate.uncertainty}</p></div>
    <p className="small muted">Saved <time dateTime={candidate.createdAt}>{dateTime(candidate.createdAt)}</time>{candidate.reviewedAt && <> · Reviewed <time dateTime={candidate.reviewedAt}>{dateTime(candidate.reviewedAt)}</time></>}</p>
    {candidate.status === 'pending' ? <form className="research-review" onSubmit={submit}><fieldset disabled={action.busy}><label>Founder review notes · required<textarea required maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Confirm or dispute Durham-area fit, what you verified on the website, and confidence in the cited sources. Explain your decision." /></label><div className="research-review-actions"><label>Review decision<select value={decision} onChange={(event) => setDecision(event.target.value as 'accept' | 'reject')}><option value="accept">Accept as discovered prospect</option><option value="reject">Reject; keep research history</option></select></label><button type="submit" className="button primary" disabled={!notes.trim()}>{action.busy ? 'Saving review…' : 'Save founder decision'}</button></div></fieldset><p className="small muted">Accepting is not qualification or permission to contact. No readiness gate changes.</p><ActionFeedback action={action} /></form> : <>{candidate.status === 'accepted' && <a className="text-button" href="/#prospects">Open prospect journeys <ArrowRight size={15} aria-hidden="true" /></a>}<ActionFeedback action={action} /></>}
  </li>;
}
