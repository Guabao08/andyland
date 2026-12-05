import type { AppState, View } from './types';
import type { ResearchStatus } from '../shared/research';

export type RoomId = 'command' | 'research' | 'pipeline' | 'outreach' | 'sales' | 'workshop' | 'finance' | 'archive';
export type OfficeRoom = {
  id: RoomId; name: string; agent: string; role: string; view: View;
  color: string; state: string; tone: 'ready' | 'working' | 'attention' | 'locked';
  detail: string; count: string;
};
export type Quest = { id: string; title: string; detail: string; xp: number; done: boolean; room: RoomId; action: string };
export type AgencyProgress = { xp: number; level: number; title: string; nextXp: number; percent: number };

export const roomInfo: Record<RoomId, { name: string; agent: string; role: string; view: View; color: string; description: string }> = {
  command: { name: 'Command room', agent: 'Founder', role: 'Final decisions', view: 'command', color: '#e8c078', description: 'Your seat at the agency. Review decisions, resolve blockers, and make the final sales call.' },
  research: { name: 'Research lab', agent: 'Scout', role: 'Market intelligence', view: 'research', color: '#b4d88b', description: 'The connected research worker finds public roofing websites around Durham and brings back cited evidence for your review.' },
  pipeline: { name: 'Map room', agent: 'Tracker', role: 'Prospect journeys', view: 'prospects', color: '#a8d5a0', description: 'A founder-managed record of each business, its evidence, qualification, and place in the journey. Not an autonomous worker.' },
  outreach: { name: 'Comms studio', agent: 'Scribe', role: 'Drafts & approvals', view: 'approvals', color: '#c5ce99', description: 'Write and review the exact outreach message. This is a manual workbench; live sending is not connected.' },
  sales: { name: 'Sales office', agent: 'Closer', role: 'Founder-led calls', view: 'sales', color: '#dfad7d', description: 'Qualify actual opportunities and prepare the calls you close yourself. No autonomous calls, invented interest, or inferred revenue.' },
  workshop: { name: 'Build workshop', agent: 'Builder', role: 'Product & delivery', view: 'workshop', color: '#e6ce91', description: 'Inspect the working fictional estimate-request tool and its saved requests. Client production hosting and notifications are not connected.' },
  finance: { name: 'Treasury', agent: 'Ledger', role: 'Budget & guardrails', view: 'operations', color: '#bbd092', description: 'Inspect tracked research costs, reservations, pause controls, and external-action prerequisites. Not a bank balance or full accounting system.' },
  archive: { name: 'Archive', agent: 'Archivist', role: 'Records & evidence', view: 'archive', color: '#b7c7a4', description: 'Read actual saved activity and the research run history. No simulated updates or fabricated agent conversations.' },
};

export function agencyQuests(state: AppState, research: ResearchStatus | null): Quest[] {
  const reviewed = research?.candidates.some((candidate) => candidate.status === 'accepted') || state.prospects.some((prospect) => ['reviewed', 'qualified', 'booked', 'won'].includes(prospect.stage));
  return [
    { id: 'field-report', title: 'Bring back the first field report', detail: 'Set up Scout, authorize a bounded research run, and save a cited business candidate.', xp: 50, done: Boolean(research?.pilotCount), room: 'research', action: 'Enter research lab' },
    { id: 'review-lead', title: 'Put a verified business on the map', detail: 'Inspect the source pages and local fit, then accept a candidate or review a prospect with evidence.', xp: 100, done: Boolean(reviewed), room: 'research', action: 'Review candidate evidence' },
    { id: 'draft', title: 'Craft the first outreach draft', detail: 'Use a sourced business email and save the exact message. No sending is enabled.', xp: 50, done: state.approvals.length > 0, room: 'outreach', action: 'Enter comms studio' },
    { id: 'decision', title: 'Make the founder decision', detail: 'Review an exact draft version and approve or reject it. A decision does not send a message.', xp: 100, done: state.approvals.some((draft) => draft.status !== 'pending'), room: 'outreach', action: 'Review the approval desk' },
    { id: 'qualified', title: 'Find a genuinely qualified opportunity', detail: 'Confirm all five qualification criteria and save supporting evidence. Interest is never assumed.', xp: 200, done: state.prospects.some((prospect) => ['qualified', 'booked', 'won'].includes(prospect.stage)), room: 'sales', action: 'Enter sales office' },
    { id: 'call', title: 'Bring an opportunity to your call', detail: 'Record a founder-led call booking only after confirming qualification and evidence.', xp: 250, done: state.prospects.some((prospect) => ['booked', 'won'].includes(prospect.stage)), room: 'sales', action: 'Prepare a founder call' },
    { id: 'won', title: 'Record the first won opportunity', detail: 'Record a genuine win with the required evidence. A won stage does not prove payment or revenue.', xp: 500, done: state.prospects.some((prospect) => prospect.stage === 'won'), room: 'sales', action: 'Review opportunity outcomes' },
  ];
}

export function agencyProgress(quests: Quest[]): AgencyProgress {
  const xp = quests.filter((quest) => quest.done).reduce((total, quest) => total + quest.xp, 0);
  const levels = [{ xp: 0, name: 'New agency' }, { xp: 100, name: 'Field office' }, { xp: 300, name: 'Lead engine' }, { xp: 600, name: 'Opportunity desk' }, { xp: 1000, name: 'Client studio' }];
  const index = levels.reduce((current, level, i) => xp >= level.xp ? i : current, 0);
  const next = levels[index + 1];
  return { xp, level: index + 1, title: levels[index].name, nextXp: next?.xp ?? levels[index].xp, percent: next ? Math.min(100, (xp - levels[index].xp) / (next.xp - levels[index].xp) * 100) : 100 };
}

export function agencyRooms(state: AppState, research: ResearchStatus | null): OfficeRoom[] {
  const run = research?.runs.find((entry) => ['running', 'queued', 'paused', 'needs_review'].includes(entry.status));
  const waiting = state.approvals.filter((draft) => draft.status === 'pending').length;
  const candidates = research?.candidates.filter((candidate) => candidate.status === 'pending').length ?? 0;
  const qualified = state.prospects.filter((prospect) => ['qualified', 'booked'].includes(prospect.stage)).length;
  const configs: Record<RoomId, Pick<OfficeRoom, 'state' | 'tone' | 'detail' | 'count'>> = {
    command: { state: waiting || run?.status === 'needs_review' ? 'Decision needed' : 'Founder-led', tone: waiting || run?.status === 'needs_review' ? 'attention' : 'ready', detail: 'Final approvals stay with you', count: `${waiting} drafts waiting` },
    research: { state: !research ? 'Status unavailable' : run?.status === 'needs_review' ? 'Incident review' : state.settings.paused || run?.status === 'paused' ? 'Paused' : run?.status === 'running' ? 'Researching' : run?.status === 'queued' ? 'Queued' : !research.provider.configured ? 'Setup needed' : candidates ? 'Review ready' : 'Ready', tone: !research || run?.status === 'needs_review' || candidates ? 'attention' : run?.status === 'running' && !state.settings.paused ? 'working' : !research.provider.configured ? 'locked' : 'ready', detail: !research ? 'Reconnect to inspect Scout’s actual state' : research.provider.configured ? 'Bounded research worker connected' : 'Add your local API key to activate', count: research ? `${candidates} candidates to review` : 'Candidate count unavailable' },
    pipeline: { state: 'Manual workbench', tone: 'ready', detail: 'Evidence before qualification', count: `${state.prospects.filter((prospect) => !['suppressed', 'lost'].includes(prospect.stage)).length} active prospects` },
    outreach: { state: 'Sending locked', tone: 'locked', detail: 'Draft and approve; never auto-send', count: `${state.approvals.length} saved drafts` },
    sales: { state: 'Founder-led', tone: qualified ? 'attention' : 'ready', detail: 'You make the final sales call', count: `${qualified} qualified / booked` },
    workshop: { state: 'Fictional demo', tone: 'locked', detail: 'Working demo; production not connected', count: `${state.requests.length} demo requests` },
    finance: { state: state.settings.paused ? 'Agency paused' : 'Guardrails on', tone: state.settings.paused ? 'attention' : 'ready', detail: '$75 tracked monthly research ceiling', count: `${state.readiness.filter((gate) => !gate.ready).length} external gates locked` },
    archive: { state: 'Local records', tone: 'ready', detail: 'Saved activity, not simulated updates', count: `${state.events.length} ledger entries` },
  };
  return (Object.keys(roomInfo) as RoomId[]).map((id) => ({ id, ...roomInfo[id], ...configs[id] }));
}
