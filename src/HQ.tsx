import { ArrowRight, Check, ChevronRight, Circle, ClipboardCheck, MousePointer2, ShieldCheck } from 'lucide-react';
import { OfficeBuilding } from './OfficeBuilding';
import { AuditTrail } from './Operations';
import { Badge } from './ui';
import type { AppState } from './types';
import type { ResearchStatus } from '../shared/research';
import type { AgencyProgress, OfficeRoom, Quest, RoomId } from './game';
type Props = {
  state: AppState; research: ResearchStatus | null; rooms: OfficeRoom[]; quests: Quest[];
  progress: AgencyProgress; enterRoom: (id: RoomId) => void;
};

export function HQ({ state, research, rooms, quests, progress, enterRoom }: Props) {
  const next = quests.find((quest) => !quest.done);
  const pending = state.approvals.filter((draft) => draft.status === 'pending').length;
  const incidents = research?.runs.filter((run) => run.status === 'needs_review').length ?? 0;
  return <div className="agency-layout">
    <div className="agency-world">
      <div className="agency-world-bar"><div><h1>Agency floor</h1><p>Your Durham woodland headquarters. Every room has a job.</p></div><div className="world-controls"><Badge tone={state.settings.paused ? 'attention' : ''}>{state.settings.paused ? 'Agency paused' : 'Founder in control'}</Badge><button className="button secondary" onClick={() => enterRoom('command')}><ClipboardCheck size={16} aria-hidden="true" />Founder desk{pending + incidents > 0 && ` · ${pending + incidents}`}</button></div></div>
      <OfficeBuilding rooms={rooms} onEnter={enterRoom} />
      <div className="world-caption"><span><MousePointer2 size={15} aria-hidden="true" />Click a room or agent to enter its workspace.</span><span><ShieldCheck size={15} aria-hidden="true" />No paid work starts from entering a room.</span></div>
      <section className="agency-feed game-panel"><div className="game-panel-heading"><h2>Agency log</h2><button className="text-button" onClick={() => enterRoom('archive')}>Open archive <ArrowRight size={15} aria-hidden="true" /></button></div><AuditTrail events={state.events} compact /></section>
    </div>
    <aside className="agency-rail" aria-label="Campaign and missions">
      <section className="mission-focus game-panel"><div className="game-panel-heading"><h2>{incidents ? 'Incident needs you' : 'Current mission'}</h2>{next && !incidents && <span className="mission-reward">+{next.xp} XP</span>}</div><div className="game-panel-body">
        {incidents ? <><h3>Inspect Scout’s interrupted run</h3><p>An earlier provider call has an uncertain outcome. Further research is blocked. Review the incident and held cost before making another commitment.</p><button className="button primary" onClick={() => enterRoom('research')}>Inspect research incident <ArrowRight size={16} aria-hidden="true" /></button></> : next ? <><h3>{next.title}</h3><p>{next.detail}</p>{!research?.provider.configured && next.room === 'research' && <p className="mission-prerequisite">Scout needs your local API key. Setup does not start paid research.</p>}<button className="button primary" onClick={() => enterRoom(next.room)}>{next.action}<ArrowRight size={16} aria-hidden="true" /></button></> : <><h3>The starter campaign is complete</h3><p>Your saved records satisfy these milestones. Continue reviewing opportunities and keeping the evidence current.</p><button className="button primary" onClick={() => enterRoom('pipeline')}>Review prospect journeys <ArrowRight size={16} aria-hidden="true" /></button></>}
      </div></section>
      <section className="campaign-progress game-panel"><div className="game-panel-heading"><h2>{progress.title}</h2><Badge>Level {progress.level}</Badge></div><div className="game-panel-body"><div className="xp-meter"><span>{progress.xp} milestone XP</span><span>{quests.filter((quest) => quest.done).length} / {quests.length} quests</span></div><progress max={100} value={progress.percent} aria-label="Agency level progress" /><p>XP reflects distinct saved milestones, not clicks, elapsed time, or email volume. It is recalculated if the supporting record changes.</p></div></section>
      <section className="quest-log game-panel"><div className="game-panel-heading"><h2>Quest log</h2><span className="small muted">The first client journey</span></div><ol className="game-quest-list">{quests.map((quest) => <li key={quest.id} className={`game-quest${quest.done ? ' is-complete' : ''}`}><button className="quest-link" onClick={() => enterRoom(quest.room)}>{quest.done ? <Check size={16} aria-label="Milestone complete" /> : <Circle size={14} aria-hidden="true" />}<span className="quest-title">{quest.title}</span><span className="quest-xp">{quest.xp} XP</span><ChevronRight size={14} aria-hidden="true" /></button></li>)}</ol></section>
      <p className="game-status-note">The game is the interface. The work, spending limits, evidence, and founder decisions are real.</p>
    </aside>
  </div>;
}
