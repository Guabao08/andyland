import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, TreeDeciduous, ChevronLeft, ClipboardCheck, Compass, FlaskConical, Home, Radio, Settings2 } from 'lucide-react';
import { api } from './api';
import { Approvals } from './Approvals';
import { Demo } from './Demo';
import { HQ } from './HQ';
import { Operations, PauseControl } from './Operations';
import { Prospects } from './Prospects';
import { Research } from './Research';
import { RoomWorkspaces } from './RoomWorkspaces';
import { agencyProgress, agencyQuests, agencyRooms, roomInfo, type RoomId } from './game';
import { Badge, ErrorNotice, money } from './ui';
import type { AppState, View } from './types';
import type { ResearchStatus } from '../shared/research';

const views: View[] = ['hq', 'command', 'research', 'prospects', 'approvals', 'sales', 'workshop', 'operations', 'archive'];
const navigation = [
  { id: 'hq', name: 'Agency floor', icon: Home },
  { id: 'research', name: 'Research lab', icon: Compass },
  { id: 'prospects', name: 'Prospect map', icon: Radio },
  { id: 'approvals', name: 'Approval desk', icon: ClipboardCheck },
  { id: 'operations', name: 'Treasury & systems', icon: Settings2 },
  { id: 'archive', name: 'Archive', icon: Archive },
] as const;
function currentView(): View {
  const hash = window.location.hash.slice(1);
  return views.includes(hash as View) ? hash as View : 'hq';
}

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [research, setResearch] = useState<ResearchStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [researchError, setResearchError] = useState('');
  const [view, setView] = useState<View>(currentView);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const sequence = useRef(0);
  const isDemo = window.location.pathname.replace(/\/$/u, '') === '/demo';
  const refresh = useCallback(async () => {
    const request = ++sequence.current;
    try {
      const [next, report] = await Promise.all([
        api<AppState>('/api/state'),
        api<ResearchStatus>('/api/research').then((value) => ({ value, error: '' }), () => ({ value: null, error: 'Research status could not be checked. Scout’s state is unknown; open the lab to reconnect.' })),
      ]);
      if (request === sequence.current) {
        setState({ ...next, events: [...next.events].sort((a, b) => new Date(b.createdAt).valueOf() - new Date(a.createdAt).valueOf()) });
        setResearch(report.value); setResearchError(report.error);
        setLoadError(''); setLastSynced(new Date());
      }
    } catch (cause) {
      if (request === sequence.current) setLoadError(cause instanceof Error ? cause.message : 'Could not load saved agency state. Reconnect before making another decision.');
      throw cause;
    } finally { if (request === sequence.current) setLoading(false); }
  }, []);
  useEffect(() => {
    void refresh().catch(() => {});
    const timer = window.setInterval(() => { void refresh().catch(() => {}); }, 10000);
    return () => window.clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    const changed = () => {
      if (window.location.hash === '#main-content') return;
      setView(currentView());
      window.requestAnimationFrame(() => document.getElementById('main-content')?.focus());
    };
    window.addEventListener('hashchange', changed);
    return () => window.removeEventListener('hashchange', changed);
  }, []);
  const room = Object.values(roomInfo).find((entry) => entry.view === view);
  useEffect(() => { document.title = isDemo ? 'Oakspan Demo Roofing — fictional' : `${room?.name || 'Agency floor'} · Oakspan Systems`; }, [room?.name, isDemo]);
  const navigate = (next: View) => { window.location.hash = next; setView(next); window.scrollTo({ top: 0, behavior: 'instant' }); };
  const enterRoom = (id: RoomId) => navigate(roomInfo[id].view);
  const retry = () => { setLoading(true); void refresh().catch(() => {}); };

  if (!state) return <div className={isDemo ? 'demo-loading' : 'game-shell'}><a className="skip-link" href="#main-content">Skip to content</a><main id="main-content" className="boot-screen"><div className="boot-brand"><TreeDeciduous size={30} aria-hidden="true" /><strong>Oakspan Systems</strong></div>{loadError ? <ErrorNotice message={loadError} retry={retry} /> : <div role="status"><h1>Opening the agency…</h1><p>Loading your saved business, not a simulation.</p></div>}{loading && loadError && <p role="status">Reconnecting…</p>}</main></div>;
  if (isDemo) return <><a className="skip-link" href="#main-content">Skip to content</a>{loadError && <ErrorNotice message={`${loadError} Visible records may be out of date.`} retry={retry} />}<Demo state={state} refresh={refresh} /></>;

  const quests = agencyQuests(state, research);
  const progress = agencyProgress(quests);
  const pending = state.approvals.filter((draft) => draft.status === 'pending').length;
  const available = Math.max(0, state.settings.aiCap - state.spend.actual - state.spend.reserved);
  const rooms = agencyRooms(state, research);
  const currentRoom = rooms.find((entry) => entry.view === view);
  return <div className="game-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="game-topline">
      <a className="game-brand" href="/#hq" onClick={(event) => { event.preventDefault(); navigate('hq'); }}><span className="game-brand-mark"><TreeDeciduous size={24} aria-hidden="true" /></span><span>OAKSPAN <strong>AGENCY HQ</strong></span></a>
      <div className="game-connection"><span className="status-dot" /><span>{loadError ? 'Connection needs attention' : 'Local save connected'}</span>{lastSynced && <time dateTime={lastSynced.toISOString()}>{lastSynced.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>}</div>
      <div className="game-header-actions"><PauseControl state={state} refresh={refresh} compact /></div>
    </header>
    <div className="game-hud" aria-label="Agency resources">
      <div className="hud-level"><img src="/game/agent-command.png" alt="" width="40" height="48" /><div><div className="hud-level-heading"><strong>LVL {progress.level}</strong><span>{progress.title}</span></div><progress aria-label="Progress toward the next agency level" max={100} value={progress.percent} /><span className="hud-xp">{progress.xp} milestone XP{progress.level < 5 ? ` / ${progress.nextXp} next level` : ' · final milestone tier'}</span></div></div>
      <dl className="hud-resource"><dt>Research budget left</dt><dd>{money(available)}<small> / {money(state.settings.aiCap)} monthly</small></dd></dl>
      <dl className="hud-resource"><dt>Held for research</dt><dd>{money(state.spend.reserved)}<small>submitted / uncertain</small></dd></dl>
      <dl className="hud-resource"><dt>Founder decisions</dt><dd>{pending}<small>drafts awaiting review</small></dd></dl>
      <dl className="hud-resource"><dt>Pilot field reports</dt><dd>{research ? `${research.pilotCount} / ${research.pilotLimit}` : '—'}<small>{state.settings.paused ? 'agency paused' : 'real work only'}</small></dd></dl>
    </div>
    <nav className="game-nav" aria-label="Agency navigation">{navigation.map((item) => { const Icon = item.icon; return <a key={item.id} href={`/#${item.id}`} className={view === item.id ? 'is-active' : ''} aria-current={view === item.id ? 'page' : undefined} onClick={(event) => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(item.id); } }}><Icon size={16} aria-hidden="true" />{item.name}{item.id === 'approvals' && pending > 0 && <span className="nav-count">{pending}</span>}</a>; })}</nav>
    <main id="main-content" className="game-main" tabIndex={-1}>
      {loadError && <ErrorNotice message={`${loadError} Visible state may be old. Refresh before repeating an action.`} retry={retry} />}
      {researchError && <ErrorNotice message={researchError} retry={retry} />}
      {view === 'hq' ? <HQ state={state} research={research} rooms={rooms} quests={quests} progress={progress} enterRoom={enterRoom} /> : <div className="game-workstation">
        <header className="workstation-header"><button className="text-button return-agency" onClick={() => navigate('hq')}><ChevronLeft size={17} aria-hidden="true" />Back to agency floor</button><div className="workstation-identity"><img className="workstation-portrait" src={`/game/agent-${currentRoom?.id || 'command'}.png`} alt="" width="64" height="80" /><div className="workstation-intro"><h1>{room?.name || 'Agency workspace'}</h1><p>{room?.agent} · {room?.role}</p><p>{room?.description}</p></div>{currentRoom && <Badge tone={currentRoom.tone === 'attention' ? 'attention' : currentRoom.tone === 'locked' ? '' : 'positive'}>{currentRoom.state}</Badge>}</div></header>
        <div className="workstation-body">
          {view === 'research' && <Research refreshWorkspace={refresh} operationsPaused={state.settings.paused} />}
          {view === 'prospects' && <Prospects state={state} refresh={refresh} openApprovals={() => navigate('approvals')} />}
          {view === 'approvals' && <Approvals state={state} refresh={refresh} />}
          {view === 'operations' && <Operations state={state} refresh={refresh} />}
          {['command', 'sales', 'workshop', 'archive'].includes(view) && <RoomWorkspaces view={view} state={state} research={research} quests={quests} enterRoom={enterRoom} />}
        </div>
      </div>}
    </main>
    <footer className="game-status-note"><span>Durham, NC · Roofing estimate-request tools</span><span>Rooms represent real capabilities. Only Scout has a connected worker implementation. Outreach disabled.</span><a href="/demo"><FlaskConical size={14} aria-hidden="true" />Fictional client demo</a></footer>
  </div>;
}
