import type { Express } from 'express';
import type { Store } from './database.js';
import type { ResearchStore } from './research-store.js';
import type { ResearchWorker } from './research-worker.js';
import { ApiError, objectInput, text } from './validation.js';
import { readResearchCredential, researchProvider } from './credentials.js';
import { businessHost } from '../shared/business.js';
import type { ResearchStatus } from '../shared/research.js';

export class ResearchController {
  constructor(readonly store: ResearchStore, private readonly agency: Store, private readonly worker: ResearchWorker) {}

  spend() {
    const { actual, reserved } = this.store.snapshot().spend;
    return { actual, reserved };
  }

  async status(): Promise<ResearchStatus> {
    const credential = await readResearchCredential();
    return {
      ...this.store.snapshot(), paused: this.agency.state().settings.paused,
      provider: {
        id: researchProvider.id, name: researchProvider.name, configured: credential.apiKey !== null, source: credential.source, model: researchProvider.model,
        storage: process.platform === 'darwin' ? `${researchProvider.name} macOS Keychain; ${researchProvider.environmentKey} override supported` : `Local ${researchProvider.environmentKey} environment override`,
      },
    };
  }

  kick() { this.worker.kick(); }

  private async requireReady() {
    if (this.agency.state().settings.paused) throw new ApiError(409, 'Local operations are paused. Resume them before authorizing research.');
    if (!(await readResearchCredential()).apiKey) throw new ApiError(409, `No usable local ${researchProvider.name} API key found. Run npm run setup:research in your own terminal for the selected provider.`);
    if (this.agency.state().settings.paused) throw new ApiError(409, 'Local operations were paused. No research authorized.');
  }

  mount(app: Express) {
    app.get('/api/research', async (_req, res) => { res.json(await this.status()); });
    app.post('/api/research/runs', async (req, res) => {
      const input = objectInput(req.body, ['budgetUsd', 'maxCandidates']);
      if (typeof input.budgetUsd !== 'number' || !Number.isFinite(input.budgetUsd) || input.budgetUsd < 1 || input.budgetUsd > 5) {
        throw new ApiError(400, 'Research run budget must be between $1 and $5.');
      }
      if (!Number.isSafeInteger(input.maxCandidates) || Number(input.maxCandidates) < 1 || Number(input.maxCandidates) > 10) {
        throw new ApiError(400, 'Candidate limit must be an integer from 1 to 10.');
      }
      await this.requireReady();
      const run = this.store.queueRun({ budgetUsd: input.budgetUsd, maxCandidates: Number(input.maxCandidates) });
      this.worker.kick();
      res.status(201).json(run);
    });
    app.post('/api/research/runs/:id/pause', (req, res) => {
      objectInput(req.body, []);
      res.json(this.store.pauseRun(req.params.id));
    });
    app.post('/api/research/runs/:id/resume', async (req, res) => {
      objectInput(req.body, []);
      await this.requireReady();
      const run = this.store.resumeRun(req.params.id);
      this.worker.kick();
      res.json(run);
    });
    app.post('/api/research/runs/:id/resolve', (req, res) => {
      const notes = text(objectInput(req.body, ['notes']), 'notes', 1000);
      res.json(this.store.resolveUnknown(req.params.id, notes));
    });
    app.patch('/api/research/schedule', async (req, res) => {
      const input = objectInput(req.body, ['enabled']);
      if (typeof input.enabled !== 'boolean') throw new ApiError(400, 'enabled must be true or false.');
      if (input.enabled) await this.requireReady();
      this.store.setSchedule(input.enabled);
      this.worker.kick();
      res.json(await this.status());
    });
    app.post('/api/research/candidates/:id/accept', (req, res) => {
      const notes = text(objectInput(req.body, ['notes']), 'notes', 1000);
      const candidate = this.store.candidate(req.params.id);
      if (candidate.status === 'accepted') { res.json(candidate); return; }
      if (candidate.status !== 'pending') throw new ApiError(409, 'This candidate has already been rejected.');
      const existing = this.agency.state().prospects.find((prospect) => businessHost(prospect.website) === businessHost(candidate.website));
      const marker = `Research candidate: ${candidate.id}\n`;
      let prospectId: string;
      if (existing) {
        if (existing.stage === 'suppressed') throw new ApiError(409, 'This business is permanently suppressed. It cannot be accepted.');
        if (!existing.evidence.startsWith(marker)) throw new ApiError(409, 'This business already exists in prospect journeys. Review that record instead; no duplicate was created.');
        // Recover an interrupted cross-database acceptance, never recreate the prospect.
        prospectId = existing.id;
      } else {
        const evidence = `${marker}AI research observation (founder review required): ${candidate.observation}\n\nLocality evidence: ${candidate.locality}\n\nUncertainty: ${candidate.uncertainty}\n\nSources:\n${candidate.sources.map((source) => `${source.title}: ${source.url}`).join('\n')}\n\nFounder review: ${notes}`;
        if (evidence.length > 6000) throw new ApiError(409, 'Candidate evidence exceeds the prospect record limit. Review this candidate manually.');
        prospectId = this.agency.createProspect({ name: candidate.name, website: candidate.website, email: '', evidence }).id;
      }
      res.json(this.store.reviewCandidate(candidate.id, 'accepted', notes, prospectId));
    });
    app.post('/api/research/candidates/:id/reject', (req, res) => {
      const notes = text(objectInput(req.body, ['notes']), 'notes', 1000);
      res.json(this.store.reviewCandidate(req.params.id, 'rejected', notes));
    });
  }
}
