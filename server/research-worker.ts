import { createResearchProvider, ResearchProviderError, type ResearchProvider, type ResearchProviderResult } from './research-provider.js';
import type { ResearchStore } from './research-store.js';

type WorkerOptions = {
  store: ResearchStore;
  getApiKey: () => Promise<string | null>;
  isPaused: () => boolean;
  excludedWebsites: () => string[];
  provider?: ResearchProvider;
};

export class ResearchWorker {
  private readonly provider: ResearchProvider;
  private started = false;
  private stopping = false;
  private requested = false;
  private timer: NodeJS.Timeout | undefined;
  private work: Promise<void> | null = null;
  private controller: AbortController | null = null;

  constructor(private readonly options: WorkerOptions) {
    this.provider = options.provider ?? createResearchProvider();
  }

  start(): void {
    if (this.started) return;
    this.options.store.recoverInterrupted();
    this.started = true;
    this.stopping = false;
    this.timer = setInterval(() => this.kick(), 30_000);
    this.timer.unref();
    this.kick();
  }

  kick(): void {
    if (!this.started || this.stopping) return;
    this.requested = true;
    if (this.work) return;
    this.work = this.drain().catch(() => {
      // A local storage/control failure must not cause automatic provider retries.
      this.stopping = true;
      console.error('Research worker stopped after a local storage or control failure. Restart Oakspan and review research cost incidents before authorizing more work.');
      clearInterval(this.timer);
      this.timer = undefined;
    }).finally(() => {
      this.work = null;
      if (this.requested && !this.stopping) this.kick();
    });
  }

  async stop(): Promise<void> {
    this.stopping = true;
    this.started = false;
    this.requested = false;
    clearInterval(this.timer);
    this.timer = undefined;
    this.controller?.abort();
    await this.work;
  }

  private async drain(): Promise<void> {
    do {
      this.requested = false;
      if (this.stopping) return;
      let apiKey: string | null = null;
      try { apiKey = await this.options.getApiKey(); } catch { /* A locked/unavailable key store is not spend authorization. */ }
      if (this.stopping) return;
      const paused = this.options.isPaused();
      this.options.store.scheduleDue(!paused && !!apiKey);
      const run = this.options.store.nextRun();
      if (!run) return;
      if (paused || !apiKey) {
        this.options.store.pauseForControl(run.id, paused ? 'Paused by agency controls. No new provider call was submitted.' : 'Paused because the local provider credential is unavailable. Configure it locally, then explicitly resume this run.');
        return;
      }
      let exclusions: string[];
      try {
        exclusions = [...this.options.excludedWebsites(), ...this.options.store.snapshot().candidates.map((candidate) => candidate.website)];
      } catch {
        this.options.store.pauseForControl(run.id, 'Paused because business exclusions could not be checked. No provider call was submitted.');
        return;
      }
      // Credential lookup is asynchronous; check controls again immediately before atomic reservation/dispatch.
      if (this.stopping || this.options.isPaused()) {
        this.options.store.pauseForControl(run.id, 'Paused by agency controls before submitting another provider call.');
        return;
      }
      const call = this.options.store.reserveCall(run.id);
      if (!call) return;
      const controller = new AbortController();
      this.controller = controller;
      const timeout = setTimeout(() => controller.abort(), 90_000);
      timeout.unref();
      let result: ResearchProviderResult | null = null;
      const aborted = Promise.withResolvers<never>();
      controller.signal.addEventListener('abort', () => aborted.reject(new ResearchProviderError('The submitted research call was interrupted or timed out. No retry was attempted.')), { once: true });
      try {
        result = await Promise.race([
          this.provider.research({ apiKey, excludedWebsites: exclusions, maxCandidates: call.maxCandidates, signal: controller.signal }),
          aborted.promise,
        ]);
        let currentExclusions: string[];
        try { currentExclusions = this.options.excludedWebsites(); }
        catch {
          this.options.store.settleCall(call.id, { ...result, candidates: [], excludedWebsites: [], failure: 'Provider usage was recorded, but findings were not saved because current business exclusions could not be checked.' });
          return;
        }
        this.options.store.settleCall(call.id, { ...result, excludedWebsites: currentExclusions });
      } catch (error) {
        const known = error instanceof ResearchProviderError ? error : null;
        if (known?.costUncertain) {
          this.options.store.markUnknown(call.id, known.message, known.requestId, known.responseId, known.usage);
        } else if (known?.usage) {
          this.options.store.settleCall(call.id, { usage: known.usage, requestId: known.requestId, responseId: known.responseId, candidates: [], excludedWebsites: [], failure: known.message });
        } else if (result) {
          // Even a local persistence failure must never discard already observed provider usage.
          this.options.store.settleCall(call.id, { ...result, candidates: [], excludedWebsites: [], failure: 'Known provider usage was retained, but research findings could not be saved safely. No retry was attempted.' });
        } else {
          this.options.store.markUnknown(call.id, known?.message ?? 'The research call ended unexpectedly. No retry was attempted.', known?.requestId, known?.responseId);
        }
        return;
      } finally {
        clearTimeout(timeout);
        this.controller = null;
      }
      if (this.stopping) return;
      // A run/global pause can arrive while a call is in flight. Its result may settle, never a new request.
      if (this.options.isPaused()) {
        this.options.store.pauseForControl(run.id, 'Paused by agency controls after the already submitted call finished.');
        return;
      }
    } while (!this.stopping);
  }
}
