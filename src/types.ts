export type Stage = 'discovered' | 'reviewed' | 'qualified' | 'booked' | 'won' | 'lost' | 'suppressed';
export type Qualification = {
  decisionMaker: boolean;
  problem: boolean;
  demoInterest: boolean;
  paidInterest: boolean;
  priceAcknowledged: boolean;
};
export type Prospect = {
  id: string;
  name: string;
  website: string;
  email: string;
  evidence: string;
  stage: Stage;
  createdAt: string;
  qualification?: Qualification;
  qualificationEvidence?: string;
};
export type Approval = {
  id: string;
  prospectId: string;
  subject: string;
  body: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  version: number;
};
export type AuditEvent = { id: string; kind: string; message: string; createdAt: string };
export type DemoRequest = {
  id: string;
  name: string;
  email: string;
  address: string;
  project: string;
  timing: string;
  phone: string;
  status: 'new' | 'contacted' | 'closed';
  createdAt: string;
};
export type AppState = {
  prospects: Prospect[];
  approvals: Approval[];
  events: AuditEvent[];
  requests: DemoRequest[];
  settings: { paused: boolean; aiCap: number; totalCap: number };
  spend: { actual: number; reserved: number };
  readiness: { id: string; label: string; ready: boolean }[];
};
export type View = 'hq' | 'command' | 'research' | 'prospects' | 'approvals' | 'sales' | 'workshop' | 'operations' | 'archive';
export const stageLabels: Record<Stage, string> = {
  discovered: 'Discovered', reviewed: 'Evidence reviewed', qualified: 'Qualified', booked: 'Call booked',
  won: 'Won', lost: 'Lost', suppressed: 'Suppressed',
};
export const qualificationLabels: Record<keyof Qualification, string> = {
  decisionMaker: 'Decision-maker confirmed',
  problem: 'Relevant problem confirmed',
  demoInterest: 'Interested in a demo',
  paidInterest: 'Willing to discuss a paid solution',
  priceAcknowledged: 'Price acknowledged ($750 setup + $149/month)',
};
export const emptyQualification: Qualification = {
  decisionMaker: false, problem: false, demoInterest: false, paidInterest: false, priceAcknowledged: false,
};
