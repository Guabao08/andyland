import { RESEARCH_PROVIDERS, type ResearchProviderId } from './research-provider.js';

export type ResearchRunStatus = 'queued' | 'running' | 'paused' | 'completed' | 'budget_exhausted' | 'failed' | 'needs_review';
export type ResearchSource = { url: string; title: string };
export type ResearchCandidate = {
  id: string; runId: string; name: string; website: string; locality: string;
  observation: string; uncertainty: string; sources: ResearchSource[];
  status: 'pending' | 'accepted' | 'rejected'; createdAt: string; reviewedAt: string | null;
  prospectId: string | null;
};
export type ResearchRun = {
  id: string; provider: ResearchProviderId; model: string; status: ResearchRunStatus; maxCandidates: number; budgetUsd: number;
  spentUsd: number; reservedUsd: number; calls: number; candidateCount: number;
  message: string; createdAt: string; updatedAt: string;
};
export type ResearchSnapshot = {
  runs: ResearchRun[]; candidates: ResearchCandidate[];
  spend: { actual: number; reserved: number; month: string; monthlyCap: number };
  pilotLimit: number; pilotCount: number; scheduled: boolean;
  nextRunAt: string | null;
};
export type ResearchStatus = ResearchSnapshot & {
  provider: { id: ResearchProviderId; name: string; configured: boolean; source: 'keychain' | 'environment' | 'none'; model: string; storage: string };
  paused: boolean;
};

export const RESEARCH_MODEL = RESEARCH_PROVIDERS.openai.model;
export const RESEARCH_PILOT_LIMIT = 10;
export const RESEARCH_MONTHLY_CAP = 75;
export const RESEARCH_CALL_RESERVATION_USD = 1;
export const RESEARCH_DEFAULT_RUN_BUDGET = 3;
