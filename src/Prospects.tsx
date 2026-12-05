import { useState, type FormEvent } from 'react';
import { ArrowRight, Ban, Check, Plus, Search, ShieldCheck } from 'lucide-react';
import { api } from './api';
import { ActionFeedback, Badge, Empty, PageHeading, dateTime, useAction } from './ui';
import { emptyQualification, qualificationLabels, stageLabels, type AppState, type Prospect, type Qualification, type Stage } from './types';

type Props = { state: AppState; refresh: () => Promise<void>; openApprovals: () => void };

export function Prospects({ state, refresh, openApprovals }: Props) {
  const [selectedId, setSelectedId] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [adding, setAdding] = useState(state.prospects.length === 0);
  const selected = state.prospects.find((prospect) => prospect.id === selectedId);
  const visible = state.prospects.filter((prospect) =>
    (filter === 'all' || prospect.stage === filter) &&
    `${prospect.name} ${prospect.email} ${prospect.website}`.toLowerCase().includes(query.toLowerCase()),
  );
  return <>
    <PageHeading title="Prospect journeys" action={<button className="button primary" onClick={() => setAdding(!adding)} aria-expanded={adding}><Plus size={17} aria-hidden="true" />{adding ? 'Close new prospect' : 'Add prospect'}</button>}>
      Small, researched, relevant. Keep the source behind every opportunity.
    </PageHeading>
    <div className="notice safety-notice"><Search size={18} aria-hidden="true" /><div><strong>Scout brings the evidence. You decide what belongs.</strong><p>The research lab saves sources, locality, and uncertainty. Only candidates you accept become discovered prospects here—without an email or qualification.</p><a className="text-button" href="/#research">Enter research lab <ArrowRight size={15} aria-hidden="true" /></a></div></div>
    {adding && <NewProspect refresh={refresh} onCreated={(prospect) => { setSelectedId(prospect.id); setAdding(false); }} />}
    <section className="panel pipeline-summary" aria-label="Pipeline stages">
      {(['discovered', 'reviewed', 'qualified', 'booked', 'won'] as Stage[]).map((stage, index) => <div key={stage} className="pipeline-step"><span className="pipeline-count">{state.prospects.filter((p) => p.stage === stage).length}</span><span>{stageLabels[stage]}</span>{index < 4 && <ArrowRight size={15} aria-hidden="true" />}</div>)}
    </section>
    <div className="workspace-grid">
      <section className="panel prospect-directory" aria-labelledby="directory-heading">
        <div className="panel-heading"><h2 id="directory-heading">Research desk</h2><span className="muted">{state.prospects.length} saved</span></div>
        <div className="directory-filters"><label className="search-field"><span className="sr-only">Search prospects</span><Search size={17} aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, email, website" /></label><label><span className="sr-only">Filter by stage</span><select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">All stages</option>{Object.entries(stageLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
        {visible.length ? <ul className="prospect-list">{visible.map((prospect) => <li key={prospect.id}><button className={`prospect-row ${selectedId === prospect.id ? 'selected' : ''}`} onClick={() => setSelectedId(prospect.id)} aria-pressed={selectedId === prospect.id}><span><strong>{prospect.name}</strong><small>{prospect.email || prospect.website}</small></span><Badge tone={prospect.stage === 'suppressed' ? 'danger' : prospect.stage === 'qualified' || prospect.stage === 'won' ? 'positive' : ''}>{stageLabels[prospect.stage]}</Badge><ArrowRight size={16} aria-hidden="true" /></button></li>)}</ul> : <Empty title={state.prospects.length ? 'No matching prospects' : 'Your first prospect starts here'}>{state.prospects.length ? 'Change the search or stage filter to find a saved record.' : 'Add a business you have actually researched. Record the source, date, and observed gap; no leads have been preloaded.'}</Empty>}
      </section>
      {selected ? <ProspectDetail key={selected.id} prospect={selected} refresh={refresh} openApprovals={openApprovals} /> : <section className="panel detail-placeholder"><ShieldCheck size={34} strokeWidth={1.4} aria-hidden="true" /><h2>Evidence before momentum.</h2><p>Select a prospect to review source notes, record qualification, or update its journey.</p><p className="small muted">Qualification is earned through a real conversation, not a calendar booking.</p></section>}
    </div>
  </>;
}

function NewProspect({ refresh, onCreated }: { refresh: () => Promise<void>; onCreated: (prospect: Prospect) => void }) {
  const [form, setForm] = useState({ name: '', website: '', email: '', evidence: '' });
  const action = useAction();
  const update = (key: keyof typeof form, value: string) => setForm((previous) => ({ ...previous, [key]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void action.run(async () => {
      const prospect = await api<Prospect>('/api/prospects', 'POST', form);
      setForm({ name: '', website: '', email: '', evidence: '' });
      await refresh(); onCreated(prospect);
    });
  };
  return <section className="panel form-panel" aria-labelledby="new-prospect-heading"><div className="panel-heading"><h2 id="new-prospect-heading">Add a researched prospect</h2><Badge>Manual research</Badge></div><form onSubmit={submit}>
    <fieldset disabled={action.busy} className="form-grid"><label>Business name<input required maxLength={200} value={form.name} onChange={(e) => update('name', e.target.value)} autoComplete="organization" /></label><label>Business website<input required type="url" maxLength={2000} placeholder="https://" value={form.website} onChange={(e) => update('website', e.target.value)} /></label><label className="full">Public business email <span className="optional">(optional)</span><input type="email" maxLength={320} value={form.email} onChange={(e) => update('email', e.target.value)} autoComplete="email" /><span className="field-hint">Only a sourced contact. Do not infer or guess an address.</span></label><label className="full">Source & observation<textarea required rows={4} maxLength={12000} value={form.evidence} onChange={(e) => update('evidence', e.target.value)} placeholder="Source URL, research date, geographic fit, observed estimate-request gap, and confidence. Distinguish an observation from an assumption." /></label><div className="form-footer full"><p>Saving a prospect does not contact anyone.</p><button className="button primary" type="submit">{action.busy ? 'Saving…' : 'Save prospect'}<ArrowRight size={16} aria-hidden="true" /></button></div></fieldset>
    <ActionFeedback action={action} />
  </form></section>;
}

function ProspectDetail({ prospect, refresh, openApprovals }: { prospect: Prospect; refresh: () => Promise<void>; openApprovals: () => void }) {
  const [stage, setStage] = useState<Stage>(prospect.stage);
  const [qualification, setQualification] = useState<Qualification>({ ...emptyQualification, ...prospect.qualification });
  const [evidence, setEvidence] = useState(prospect.qualificationEvidence || '');
  const [confirmSuppress, setConfirmSuppress] = useState(false);
  const [contactEmail, setContactEmail] = useState('');
  const [contactSource, setContactSource] = useState('');
  const action = useAction();
  const gated = ['qualified', 'booked', 'won'].includes(stage);
  const suppressed = prospect.stage === 'suppressed';
  const website = /^https?:\/\//i.test(prospect.website) ? prospect.website : undefined;
  const save = (event: FormEvent) => {
    event.preventDefault();
    void action.run(async () => {
      await api(`/api/prospects/${encodeURIComponent(prospect.id)}`, 'PATCH', { stage, ...(gated ? { qualification, qualificationEvidence: evidence } : {}) });
      await refresh();
    }, 'Journey saved. No external action was taken.');
  };
  return <section className="panel prospect-detail" aria-labelledby="prospect-name">
    <div className="panel-heading"><h2 id="prospect-name">{prospect.name}</h2><Badge tone={suppressed ? 'danger' : ''}>{stageLabels[prospect.stage]}</Badge></div>
    <dl className="record-facts"><div><dt>Website</dt><dd>{website ? <a href={website} target="_blank" rel="noopener noreferrer">{prospect.website}</a> : prospect.website}</dd></div><div><dt>Recipient</dt><dd>{prospect.email || 'No business email recorded'}</dd></div><div><dt>Added</dt><dd>{dateTime(prospect.createdAt)}</dd></div></dl>
    <h3>Research evidence</h3><p className="preserve evidence-block">{prospect.evidence}</p>
    {!prospect.email && !suppressed && <form className="journey-form" onSubmit={(event) => {
      event.preventDefault();
      void action.run(async () => {
        await api(`/api/prospects/${encodeURIComponent(prospect.id)}`, 'PATCH', { email: contactEmail, emailSource: contactSource });
        await refresh();
      }, 'Sourced contact saved. No message was sent.');
    }}><fieldset disabled={action.busy}><label>Sourced business email<input type="email" required maxLength={254} value={contactEmail} onChange={(event) => setContactEmail(event.target.value)} /></label><label>Contact source<textarea required maxLength={2000} value={contactSource} onChange={(event) => setContactSource(event.target.value)} placeholder="Public source URL and date checked. Never infer an address." /></label><button className="button primary" type="submit">Save sourced contact</button></fieldset></form>}
    {suppressed ? <div className="notice"><Ban size={18} aria-hidden="true" /><div><strong>Suppression is active</strong><p>This prospect cannot advance or receive a new draft. Pending and approved drafts have been invalidated.</p></div></div> : <>
      <form onSubmit={save} className="journey-form"><fieldset disabled={action.busy}><label>Update journey<select value={stage} onChange={(e) => { setStage(e.target.value as Stage); action.clear(); }}>{Object.entries(stageLabels).filter(([value]) => value !== 'suppressed').map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        {gated && <fieldset className="qualification"><legend>Qualification evidence required</legend><p className="field-hint">Confirm all five from a real exchange. Do not check an assumption.</p>{(Object.entries(qualificationLabels) as [keyof Qualification, string][]).map(([key, label]) => <label className="check-label" key={key}><input type="checkbox" required checked={qualification[key]} onChange={(e) => setQualification((previous) => ({ ...previous, [key]: e.target.checked }))} /><span>{label}</span></label>)}<label>Supporting conversation excerpts<textarea required rows={5} maxLength={12000} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="Record what was said, by whom, and when. Explain how it supports the five qualification criteria." /></label><p className="field-hint">“Won” is a founder-recorded stage, not evidence of collected revenue. No payment provider is configured.</p></fieldset>}
        <button className="button primary" type="submit"><Check size={16} aria-hidden="true" />{action.busy ? 'Saving…' : 'Save journey'}</button>
      </fieldset></form>
      <div className="detail-actions"><button className="text-button" onClick={openApprovals}>Open outreach drafts <ArrowRight size={15} aria-hidden="true" /></button><button className="text-button danger-text" onClick={() => setConfirmSuppress(!confirmSuppress)} aria-expanded={confirmSuppress}>Suppress prospect</button></div>
      {confirmSuppress && <div className="suppression-confirm"><h3>Stop work on this prospect?</h3><p>Suppression is permanent in this local interface. It invalidates pending and approved drafts. Keep the record so it cannot be silently re-enrolled.</p><div className="button-row"><button className="button danger-button" disabled={action.busy} onClick={() => void action.run(async () => { await api(`/api/prospects/${encodeURIComponent(prospect.id)}/suppress`, 'POST', {}); setConfirmSuppress(false); await refresh(); }, 'Prospect suppressed; draft approvals invalidated.')}><Ban size={16} aria-hidden="true" />Confirm suppression</button><button className="button secondary" disabled={action.busy} onClick={() => setConfirmSuppress(false)}>Keep prospect</button></div></div>}
    </>}
    <ActionFeedback action={action} />
  </section>;
}
