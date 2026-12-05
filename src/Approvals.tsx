import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, FilePenLine, LockKeyhole, Plus, X } from 'lucide-react';
import { api } from './api';
import { ActionFeedback, Badge, Empty, PageHeading, dateTime, useAction } from './ui';
import type { AppState, Approval, Prospect } from './types';

export function Approvals({ state, refresh }: { state: AppState; refresh: () => Promise<void> }) {
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState('pending');
  const pending = state.approvals.filter((draft) => draft.status === 'pending');
  const visible = state.approvals.filter((draft) => filter === 'all' || draft.status === filter);
  const eligible = state.prospects.filter((prospect) => prospect.stage !== 'suppressed' && prospect.email);
  return <>
    <PageHeading title="The approval desk" action={<button className="button primary" onClick={() => setCreating(!creating)} aria-expanded={creating}><Plus size={17} aria-hidden="true" />{creating ? 'Close new draft' : 'Write a draft'}</button>}>Your judgment is the gate. Review the exact recipient, subject, and message.</PageHeading>
    <div className="notice safety-notice"><LockKeyhole size={20} aria-hidden="true" /><div><strong>Approved means reviewed. It never means sent.</strong><p>This local workspace has no sending integration or send action. Editing a saved draft returns it to pending review. Suppression invalidates approvals.</p></div></div>
    {creating && (eligible.length ? <CreateDraft prospects={eligible} refresh={refresh} onCreated={() => { setCreating(false); setFilter('pending'); }} /> : <section className="panel"><Empty title="A sourced recipient comes first">Add a non-suppressed prospect with a public business email in Prospect journeys before creating a draft.</Empty><a className="button secondary empty-link" href="/#prospects">Go to prospects <ArrowRight size={16} aria-hidden="true" /></a></section>)}
    <section className="draft-workspace" aria-label="Saved outreach drafts"><div className="section-heading"><h2>Saved drafts <span className="heading-count">{state.approvals.length}</span></h2><label className="filter-label"><span>Show</span><select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="pending">Pending review ({pending.length})</option><option value="approved">Reviewed & approved</option><option value="rejected">Rejected</option><option value="all">All drafts</option></select></label></div>
      {visible.length ? <div className="draft-list">{visible.map((draft) => <DraftEditor key={draft.id} draft={draft} prospect={state.prospects.find((p) => p.id === draft.prospectId)} refresh={refresh} />)}</div> : <section className="panel"><Empty title={state.approvals.length ? 'No drafts in this view' : 'Nothing is waiting for a rubber stamp'}>{state.approvals.length ? 'Choose another review status, or write a new draft.' : 'Write a short, specific note grounded in a saved prospect’s research. Every draft needs your review; nothing goes out automatically.'}</Empty></section>}
    </section>
  </>;
}

function CreateDraft({ prospects, refresh, onCreated }: { prospects: Prospect[]; refresh: () => Promise<void>; onCreated: () => void }) {
  const [prospectId, setProspectId] = useState(prospects[0]?.id || '');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const action = useAction();
  const prospect = prospects.find((p) => p.id === prospectId);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void action.run(async () => { await api('/api/approvals', 'POST', { prospectId, subject, body }); setSubject(''); setBody(''); await refresh(); onCreated(); });
  };
  return <section className="panel form-panel"><div className="panel-heading"><h2>Write an evidence-led draft</h2><FilePenLine size={20} aria-hidden="true" /></div><form onSubmit={submit}><fieldset disabled={action.busy} className="form-grid"><label className="full">Prospect<select value={prospectId} required onChange={(e) => setProspectId(e.target.value)}>{prospects.map((p) => <option value={p.id} key={p.id}>{p.name} — {p.email}</option>)}</select></label>{prospect && <div className="full source-preview"><strong>To: {prospect.email}</strong><details><summary>Read the saved research evidence</summary><p className="preserve">{prospect.evidence}</p></details></div>}<label className="full">Subject<input required maxLength={500} value={subject} onChange={(e) => setSubject(e.target.value)} /></label><label className="full">Exact message body<textarea required rows={8} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write the actual text for review. Make only evidenced observations, identify Oakspan truthfully, and avoid promises of customers or revenue." /></label><div className="form-footer full"><p>Saved locally as pending. No email will be sent.</p><button className="button primary" type="submit">{action.busy ? 'Saving…' : 'Save for review'}<ArrowRight size={16} aria-hidden="true" /></button></div></fieldset><ActionFeedback action={action} /></form></section>;
}

function DraftEditor({ draft, prospect, refresh }: { draft: Approval; prospect?: Prospect; refresh: () => Promise<void> }) {
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const [reviewedVersion, setReviewedVersion] = useState(draft.version);
  const action = useAction();
  const dirty = subject !== draft.subject || body !== draft.body;
  const blocked = !prospect || prospect.stage === 'suppressed';
  const review = (status: 'approved' | 'rejected') => void action.run(async () => {
    await api(`/api/approvals/${encodeURIComponent(draft.id)}`, 'PATCH', { status, version: reviewedVersion }); await refresh();
  }, status === 'approved' ? 'Exact saved draft reviewed and approved. No email was sent.' : 'Draft rejected. No email was sent.');
  const save = (event: FormEvent) => {
    event.preventDefault();
    void action.run(async () => { const saved = await api<Approval>(`/api/approvals/${encodeURIComponent(draft.id)}`, 'PATCH', { subject, body, version: reviewedVersion }); setReviewedVersion(saved.version); await refresh(); }, 'Changes saved. The draft now requires a new review.');
  };
  return <article className="panel draft-editor"><div className="draft-header"><div><h3>{prospect?.name || 'Unavailable prospect'}</h3><p className="small muted">Created {dateTime(draft.createdAt)}</p></div><Badge tone={draft.status === 'approved' ? 'positive' : draft.status === 'rejected' ? 'danger' : 'attention'}>{draft.status === 'approved' ? 'Reviewed · not sent' : draft.status === 'rejected' ? 'Rejected' : 'Pending review'}</Badge></div>
    <div className="recipient-line"><span>Exact recipient</span><strong>{prospect?.email || 'No recipient available'}</strong></div>
    {blocked && <div className="notice"><LockKeyhole size={18} aria-hidden="true" /><p>This prospect is suppressed or unavailable. Draft changes and approval are blocked.</p></div>}
    <form onSubmit={save}><fieldset disabled={action.busy || blocked}><label>Subject<input required maxLength={500} value={subject} onChange={(e) => { setSubject(e.target.value); action.clear(); }} /></label><label>Message body<textarea required rows={8} maxLength={20000} value={body} onChange={(e) => { setBody(e.target.value); action.clear(); }} /></label><div className="draft-edit-actions"><button type="submit" className="button secondary" disabled={!dirty}>{action.busy ? 'Saving…' : 'Save edits & reset review'}</button>{dirty && <button type="button" className="text-button" onClick={() => { setSubject(draft.subject); setBody(draft.body); action.clear(); }}>Discard local edits</button>}</div></fieldset></form>
    {dirty && <p className="unsaved-note">Unsaved edits. Save the exact content before approving or rejecting it.</p>}
    <div className="review-footer"><p><LockKeyhole size={15} aria-hidden="true" />Review only. No sending capability.</p><div className="button-row"><button className="button secondary" disabled={action.busy || dirty || blocked || draft.status === 'rejected'} onClick={() => review('rejected')}><X size={16} aria-hidden="true" />Reject</button><button className="button primary" disabled={action.busy || dirty || blocked || draft.status === 'approved'} onClick={() => review('approved')}><Check size={16} aria-hidden="true" />Approve exact draft</button></div></div><ActionFeedback action={action} />
  </article>;
}
