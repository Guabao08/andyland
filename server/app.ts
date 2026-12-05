import express, { type ErrorRequestHandler, type Request, type Response, type NextFunction } from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { ApiError, objectInput, text, email, website, choice, stages, qualification } from './validation.js';
import type { Store } from './database.js';
import type { ResearchController } from './research-controller.js';

interface Session { token: string; expiresAt: number }
const sessionLifetime = 12 * 60 * 60 * 1000;
const cookieName = 'oakspan_session';

function sessionId(req: Request) {
  const values = (req.headers.cookie || '').split(';').map((part) => part.trim())
    .filter((part) => part.startsWith(`${cookieName}=`));
  if (values.length !== 1) return undefined;
  const value = values[0]?.slice(cookieName.length + 1);
  return value && /^[a-f0-9]{64}$/u.test(value) ? value : undefined;
}

export function createApp(store: Store, port: number, research: ResearchController) {
  const app = express();
  const sessions = new Map<string, Session>();
  const allowedHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`]);
  if (port === 80) { allowedHosts.add('localhost'); allowedHosts.add('127.0.0.1'); }
  app.disable('x-powered-by');
  app.set('trust proxy', false);

  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
    });
    const host = req.headers.host;
    if (!host || !allowedHosts.has(host.toLowerCase())) return res.status(403).json({ error: 'Only the local Oakspan host is allowed.' });
    const origin = req.headers.origin;
    const expectedOrigin = `http://${host.toLowerCase()}`;
    if (origin && origin !== expectedOrigin) return res.status(403).json({ error: 'Cross-origin access is not allowed.' });
    if (req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'Cross-site access is not allowed.' });
    next();
  });

  app.get('/api/session', (req, res) => {
    const now = Date.now();
    for (const [id, session] of sessions) if (session.expiresAt <= now) sessions.delete(id);
    let id = sessionId(req);
    let session = id ? sessions.get(id) : undefined;
    if (!session) {
      if (sessions.size >= 256) {
        res.status(429).json({ error: 'Too many local sessions. Close unused sessions and retry after they expire.' });
        return;
      }
      id = randomBytes(32).toString('hex');
      session = { token: randomBytes(32).toString('hex'), expiresAt: now + sessionLifetime };
      sessions.set(id, session);
    }
    res.cookie(cookieName, id, { httpOnly: true, sameSite: 'strict', path: '/', maxAge: session.expiresAt - now });
    res.json({ csrfToken: session.token });
  });

  app.use('/api', (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') return next();
    if (!['POST', 'PATCH'].includes(req.method)) return res.status(405).json({ error: 'This API method is not supported.' });
    const expectedOrigin = `http://${req.headers.host?.toLowerCase()}`;
    if (req.headers.origin !== expectedOrigin) return res.status(403).json({ error: 'A matching local Origin header is required.' });
    const id = sessionId(req);
    const session = id ? sessions.get(id) : undefined;
    const token = req.headers['x-csrf-token'];
    if (!session || session.expiresAt <= Date.now() || typeof token !== 'string' || !/^[a-f0-9]{64}$/u.test(token)
      || !timingSafeEqual(Buffer.from(token, 'hex'), Buffer.from(session.token, 'hex'))) {
      return res.status(403).json({ error: 'Session expired or CSRF token invalid. Refresh the session and try again.' });
    }
    const bodylessSuppression = req.method === 'POST' && /^\/prospects\/[^/]+\/suppress$/u.test(req.path)
      && !req.headers['transfer-encoding'] && (!req.headers['content-length'] || req.headers['content-length'] === '0');
    if (!req.is('application/json') && !bodylessSuppression) return res.status(415).json({ error: 'Use an application/json request body.' });
    next();
  });
  app.use('/api', express.json({ limit: '32kb', strict: true }));

  app.get('/api/state', (_req, res) => { res.json({ ...store.state(), spend: research.spend() }); });
  research.mount(app);
  app.post('/api/prospects', (req, res) => {
    const input = objectInput(req.body, ['name', 'website', 'email', 'evidence']);
    res.status(201).json(store.createProspect({
      name: text(input, 'name', 160), website: website(input), email: email(input, false), evidence: text(input, 'evidence', 6000),
    }));
  });
  app.patch('/api/prospects/:id', (req, res) => {
    const input = objectInput(req.body, ['stage', 'qualification', 'qualificationEvidence', 'email', 'emailSource']);
    if ('email' in input || 'emailSource' in input) {
      if ('stage' in input || 'qualification' in input || 'qualificationEvidence' in input) throw new ApiError(400, 'Save contact information separately from journey changes.');
      res.json(store.addContact(req.params.id, email(input), text(input, 'emailSource', 2000)));
      return;
    }
    const stage = choice(input, 'stage', stages);
    if (['qualified', 'booked', 'won'].includes(stage)) {
      res.json(store.changeStage(req.params.id, stage, qualification(input), text(input, 'qualificationEvidence', 6000)));
    } else {
      if ('qualification' in input || 'qualificationEvidence' in input) throw new ApiError(400, 'Qualification details are only accepted for qualified, booked, or won stages.');
      res.json(store.changeStage(req.params.id, stage));
    }
  });
  app.post('/api/prospects/:id/suppress', (req, res) => {
    objectInput(req.body ?? {}, []);
    res.json(store.suppress(req.params.id));
  });
  app.post('/api/approvals', (req, res) => {
    const input = objectInput(req.body, ['prospectId', 'subject', 'body']);
    res.status(201).json(store.createApproval({ prospectId: text(input, 'prospectId', 64), subject: text(input, 'subject', 200), body: text(input, 'body', 12000) }));
  });
  app.patch('/api/approvals/:id', (req, res) => {
    const input = objectInput(req.body, ['subject', 'body', 'status', 'version']);
    if ('version' in input && (!Number.isSafeInteger(input.version) || Number(input.version) < 1)) throw new ApiError(400, 'Draft version must be a positive integer.');
    if ('status' in input) {
      if ('subject' in input || 'body' in input) throw new ApiError(400, 'Edit a draft separately from approving or rejecting it.');
      if (!('version' in input)) throw new ApiError(400, 'The reviewed draft version is required.');
      res.json(store.editApproval(req.params.id, { status: choice(input, 'status', ['approved', 'rejected'] as const), version: Number(input.version) }));
    } else {
      if (!('subject' in input) && !('body' in input)) throw new ApiError(400, 'Provide a subject or body to edit.');
      res.json(store.editApproval(req.params.id, {
        ...('subject' in input ? { subject: text(input, 'subject', 200) } : {}),
        ...('body' in input ? { body: text(input, 'body', 12000) } : {}),
        ...('version' in input ? { version: Number(input.version) } : {}),
      }));
    }
  });
  app.patch('/api/settings', (req, res) => {
    const input = objectInput(req.body, ['paused']);
    if (typeof input.paused !== 'boolean') throw new ApiError(400, 'paused must be true or false.');
    res.json(store.setPaused(input.paused));
    research.kick();
  });
  app.post('/api/demo/requests', (req, res) => {
    const input = objectInput(req.body, ['name', 'email', 'address', 'project', 'timing', 'phone']);
    res.status(201).json(store.createRequest({ name: text(input, 'name', 160), email: email(input),
      address: text(input, 'address', 500), project: text(input, 'project', 2000), timing: text(input, 'timing', 200), phone: text(input, 'phone', 50, false) }));
  });
  app.patch('/api/demo/requests/:id', (req, res) => {
    const input = objectInput(req.body, ['status']);
    res.json(store.changeRequestStatus(req.params.id, choice(input, 'status', ['new', 'contacted', 'closed'] as const)));
  });
  app.use('/api', (_req, res) => { res.status(404).json({ error: 'API endpoint not found.' }); });
  app.use('/api', apiErrorHandler);
  return app;
}

export const apiErrorHandler: ErrorRequestHandler = (error: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error && typeof error === 'object' && 'type' in error) {
    if (error.type === 'entity.too.large') { res.status(413).json({ error: 'Request body exceeds the 32 KB limit.' }); return; }
    if (error.type === 'entity.parse.failed') { res.status(400).json({ error: 'Request body must contain valid JSON.' }); return; }
    if (error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') { res.status(415).json({ error: 'Unsupported request encoding.' }); return; }
  }
  console.error('Oakspan request failed:', error instanceof Error ? error.message : 'Unknown error');
  res.status(500).json({ error: 'The local operation failed. Check saved run status before retrying; no research is automatically resubmitted.' });
};
