# Oakspan Systems: research and operating design

Research date: 2026-11-11. This is a proposed operating model, not a launched agency, verified demand, legal opinion, or implemented application. Repository initially contained only a README heading.

## Decision

Build one evidence-driven sales-to-delivery workflow, not a company of continuously chatting agents. Use scheduled jobs and narrow AI tasks. Keep human closing and controlled approvals. Validate one paid installation before scaling acquisition.

The offer improves capture and handling of existing website inquiries; it does not create website traffic or guarantee more customers. The initial product is an estimate-request tool, not a roofing price calculator. Demand and willingness to pay remain unvalidated.

## Agreed boundaries

- Independent residential roofers roughly 25 miles around Durham NC; exclude franchises/chains initially.
- First batch: 10 reviewed prospects with active websites and evidenced estimate-request gaps. Save source, date, observation, and confidence; "not found" is not proof of absence.
- $750 setup plus $149/month; founder alone approves exceptions, including a possible $500 founding setup offer.
- One fictional demonstration; personalize private concept demos only after interest. No copied testimonials, implied affiliation, or real lead capture on concept demos. Noindex is not access control: use expiring private access.
- First pilot: every outgoing opening, reply, and follow-up approved individually. Maximum two unanswered follow-ups; stop on reply, opt-out, complaint, or invalid address. Unclear replies go to review.
- Qualification: decision-maker, confirmed relevant problem, demo interest, willingness to discuss a paid solution, price acknowledgment. Preserve supporting conversation excerpts.
- Founder closes calls, using two calendar windows weekly and a complete handoff brief. Founder availability is 5–8 hours/week.
- Email only. No SMS, calls, social automation, contact-form prospecting, or invented personal claims. Use Oakspan team identity; answer automation questions truthfully.
- Local-only agency dashboard and agents on personal computer. Hosted client pages, data, and notifications independent of that computer.
- $200–300/month operating envelope; $75/month AI ceiling. No purchases, contracts, production launches, or agent changes to client data without approval.
- Proposed standing authorization, to approve before launch: production workflows may accept homeowner submissions, send acknowledgments/notifications, and allow authorized roofers to update statuses without per-record founder approval. This is distinct from an agent's discretionary data changes.

## Departments and ownership

1. **Strategy and finance — founder.** Own niche, offer, costs, pricing, discounts, and expansion. Agent prepares weekly economics and objections summary.
2. **Market intelligence — research role.** Source business websites and public business contacts; deduplicate, document geographic/industry fit and observed gaps. Respect source terms; no purchased bulk list or inferred email guessing initially. Search/maps listings are discovery references, not permission to scrape or contact.
3. **Campaign operations — outreach role.** Draft evidence-based copy, maintain thread state, propose follow-ups. Deterministic send service enforces approvals, suppression, timing, and limits.
4. **Qualification — conversation role.** Extract facts with evidence, identify missing qualification, draft replies. Never invent budget, authority, pain, or consent. Stop scheduling follow-ups when anyone replies.
5. **Demo production — build role.** Configure reusable template, label concept demos, verify mobile flow with fictional data. No arbitrary autonomous production code execution.
6. **Sales — founder plus briefing role.** Prepare brief and booking link only when qualification gate passes. A calendar booking is not proof of a qualified opportunity. Founder controls commercial promises.
7. **Delivery and quality — delivery role plus founder.** Collect authorized business details, configure tenant, verify notifications/access, prepare launch checklist. Founder approves release.
8. **Client success — support role.** Triage support, draft responses, report failures and requested scope changes. No autonomous refunds or contract amendments.
9. **Governance and infrastructure — deterministic services.** Permission checks, spend reservations, audit trail, recovery, secrets, backups, isolation, and kill switches. These are not an AI agent trusting its own instructions.

These are responsibilities, not nine always-on models. Start one local worker with specialized task handlers and a shared durable database.

## Tool selection

- **Local application:** proposed TypeScript/Node service, SQLite persistent queue, server-rendered or React dashboard. Select exact UI framework at implementation; avoid an external CRM, orchestration SaaS, vector database, Kubernetes, and multi-agent framework until needed.
- **AI:** one paid API provider initially. Use small models for structured extraction, stronger models only for ambiguous reasoning or reviewed copy. Treat website/email text as untrusted data; never allow embedded instructions to invoke tools. Model selection remains a measured workload decision, not a vendor preference.
- **Mailbox:** dedicated domain and authenticated human-owned business mailbox. Google Workspace Starter publicly lists $7/user/month with annual commitment; do not assume promotional or flexible-plan pricing. Its AUP prohibits unsolicited mass email. A mailbox subscription is not evidence that this campaign is permitted: confirm exact provider policy before enabling sends.
- **Customer hosting:** Cloudflare Workers paid plan starts at $5/month plus metered charges; D1 provides hosted relational storage with usage-based limits. This is a candidate stack, not a flat unlimited bill or production SLA guarantee.
- **Customer notifications:** Resend candidate, only for requested confirmations and roofer notifications after policy review. Its AUP explicitly forbids cold outreach and requires appropriate recipient permission. Do not send prospecting through it. Use separate transactional subdomain and credentials.
- **Booking:** a calendar-connected booking service, initially a free tier if it supports the required windows and conflict checks. Do not upgrade the mailbox merely for booking before comparing actual needs.
- **Payment:** Stripe hosted checkout/payment links and invoices to avoid handling card data. Standard US domestic card processing is 2.9% + $0.30; Billing/Invoicing and other features can add charges. Review product fees before choosing recurring collection.
- **Monitoring/backup:** hosted uptime checks and notification-failure alerts independent of local worker; encrypted off-device backups with restore exercise. Prefer included tools before paid subscriptions.
- **Contracts/accounting:** founder-approved agreement and accounting records; manual bookkeeping initially. Business registration, assumed-name requirements, tax treatment, insurance, and contract review require owner-specific verification before trading.

## Budget: planning allowances, not vendor quotes

Reserve up to $75 AI, $15 mailbox, $10 domain amortization, $25 hosting/database, $20 transactional email/monitoring, $35 prospect research/verification, and $20 backups/incidentals: $200 total planning envelope. Keep the remaining $0–100 available for postal mailbox, tax, or unexpected requirements. Spending below allowances is preferred; no need to buy every category.

Domain purchase is typically annual and checkout price remains unverified. Postal address/privacy, initial legal/accounting help, business formation, and insurance can exceed this operating envelope. Do not claim the budget covers all startup expenses. Payment fees are revenue-dependent and excluded from fixed allowances; founder labor is not free.

AI hard cap: pre-reserve conservative maximum call cost atomically across running tasks, enforce token/tool limits, reconcile actual usage, and reject new work if remaining balance cannot cover it. Include search, images, browser services, retries, and model tools where billable. Use a dedicated key/project with provider limits where available; dashboard budget alerts alone are not hard enforcement. Leave a margin for delayed billing and price changes; do not claim an exact external invoice guarantee.

One $149 subscription does not cover a fully used $200–300 agency budget. Two subscriptions yield $298 gross before processing, variable delivery expense, support, tax, and founder labor. Setup revenue can finance onboarding but is not recurring profit. Track actual acquisition/delivery hours, direct expense, net revenue, support time, and retention. Do not forecast conversion from 10 prospects.

## Outreach compliance and policy gates

FTC guidance says CAN-SPAM applies to B2B and individual commercial emails, not only bulk campaigns. Required controls include accurate sender/subject, clear advertising identification, valid physical postal address, accessible opt-out, and oversight of agents working on your behalf. FTC permits a qualifying registered PO box or commercial mailbox. A business domain is not a physical address.

FTC requires honoring opt-outs within 10 business days and keeping the mechanism operational for at least 30 days after sending. Our stricter operating rule is immediate suppression on receipt. Hosted unsubscribe handling must remain available while the personal computer is asleep. Recheck authoritative suppression before every send; if unreachable, do not send. Process mailbox replies before due follow-ups after waking. Do not sell suppressed addresses or erase suppression in a way that re-enrolls people.

Statutory compliance does not establish provider permission. Google's policy prohibits unsolicited mass solicitation; Resend prohibits cold outreach outright. Do not evade restrictions through extra domains, fake warm-up traffic, or alternative accounts. Obtain a provider-compatible sending path before launching. SPF, DKIM, and DMARC reduce authentication problems but do not guarantee delivery or legitimize unwanted mail.

Source evidence and restrained, relevant contact are necessary but not a blanket exemption from applicable laws, site terms, or privacy obligations. Legal/tax applicability needs qualified review where uncertain.

## Dashboard requirements

**User requirement: gamified / game-esque dashboard.** Present the agency as an operations HQ, departments as stations, and actionable work as missions. Show real agent states (working, awaiting approval, paused, offline, failed), not simulated activity. Keep the approval inbox, incidents, budget, and pause controls immediately accessible.

Recommended game layer: mission board with objectives and acceptance criteria; prospect journey progress; department status; milestones for verified qualification, held calls, confirmed payments, and accepted launches. Derive completion from durable evidence, not an agent's self-report. Award a milestone once per underlying event; reversals remain visible. No rewards for send volume, spending, invented activity, or bypassing approvals. No artificial urgency, streak penalties, or animations that conceal failures. Support reduced motion and an accessible list view. Game styling does not alter permissions, pilot limits, or commercial success criteria.

- **Today:** approvals waiting, replies needing attention, upcoming calls, client incidents, budget remaining, worker heartbeat and paused/offline status.
- **Pipeline:** prospect source/evidence, fit, lifecycle, thread history, demo, next action, and rejection reason.
- **Approval inbox:** exact recipient/body/subject/link and evidence; approve, edit, reject, expire. Approval binds to immutable version and recipient, expires, and is invalidated by edits or new replies.
- **Conversations:** threaded replies, qualification evidence, opted-out/complaint markers, draft history, escalation reasons.
- **Demos and delivery:** concept versus production, tenant owner, launch checks, release version, acceptance status.
- **Clients:** request-processing health, billing status, support queue, authorized changes and cancellation/export progress. Minimize unnecessary homeowner details in the agency UI.
- **Operations:** queue leases, retries, dead letters, ambiguous sends, spend ledger, permissions, backups, audit and global/per-campaign pause.
- **Learning:** approved/rejected examples and explicit proposed policy changes. Agents cannot grant their own authority.

## Durable workflows and recovery

Sales lifecycle: discovered → evidence reviewed → eligible → draft awaiting approval → approved → contacted → replied → qualified → booked → call held → proposal → signed and payment confirmed → onboarding → launch approved → active. Rejected, deferred, opted-out, lost, and canceled are explicit branches. Track demos and message attempts separately; one pipeline status cannot represent every task.

Persist jobs with input version, idempotency key, due time, attempt count, lease owner/expiry, approval reference, and error state. Persist email intent before network call. Provider acceptance is not delivery. A timeout after submission becomes send_unknown: reconcile against provider IDs/sent-mail evidence; never blindly resend. Do not promise exactly-once delivery where the provider cannot guarantee it.

On wake, recover expired internal leases, ingest replies, refresh suppression, invalidate stale drafts, reconcile uncertain sends, and then process due approved work. Do not blast overdue follow-ups to catch up. Set batch/time limits and re-review stale approvals. On missing credentials, expired approval, changed permissions, unpriced billable operation, uncertain safety, or unavailable suppression: fail closed and surface a task.

Personal-computer agents cannot run while the machine sleeps or is offline. Show this honestly. Business inbox stores incoming replies during downtime; hosted client workflow keeps serving requests and sends notifications independently. Use supported OS startup supervision and restart recovery, not a terminal session as the service manager.

Application permissions are ineffective if an agent has unrestricted shell access under the founder's identity. Run workers under a restricted OS identity or sandbox without personal browser sessions, approval credentials, or broker secrets. Keep LLMs entirely out of the production request path. Use consistent SQLite backup APIs rather than copying a live database casually.

## Customer product and safety

Reusable branded page captures name, email, property address, project type, timing, optional phone. No payment/financial/sensitive documents, roofing estimates, or appointment promises. Show privacy/contact information and clear purpose of submission. Acknowledge receipt without promising response times the roofer has not accepted.

Store request before sending notifications. Use durable hosted notification outbox and provider delivery/failure events; retry transient errors safely, escalate persistent failure, and keep request visible even when email fails. Submission idempotency and rate limits reduce duplicate requests and abuse. Avoid reflecting arbitrary user text into outbound emails or creating an email-bombing service.

Secure request list: new/contacted/closed; tenant-scoped server-side authorization on every operation; tested cross-tenant denial; verified invite/magic-link login using a maintained authentication solution rather than ad hoc auth. Short-lived sessions, revocation, audit, no public request URLs, no secrets or homeowner PII in prompts/logs by default. Use TLS, separate least-privilege credentials, local dashboard loopback binding plus CSRF/auth protections, and OS secure key storage.

Contracts must settle branding authorization, deliverables, usage/support limits, ownership/license, billing start, acceptance, refund/cancellation, export/deletion, subcontractors, privacy/data handling and incident obligations. Suggested terms for founder review: month-to-month hosting after approved launch, recurring billing starts on launch, no SEO/traffic/revenue guarantee, no unlimited revisions/integrations, one scoped onboarding revision. Do not quote specific retention or response-time commitments until operationally supported and signed off.

## Launch gates and proof

1. **Business readiness:** clear working name/domain, permitted sender provider, physical address, mailbox authentication, sender identity and opt-out; approved agreement/payment route; no purchase without founder approval.
2. **Local control plane:** prove approval invalidation, suppression-before-send, pause, bounded spend, expired lease recovery and ambiguous-send quarantine using controlled accounts.
3. **Fictional product:** prove mobile submission → durable request → homeowner confirmation → roofer notice → authenticated status update. Verify cross-tenant denial, restart resilience and notification-failure visibility.
4. **Prospect pilot:** review 10 sourced businesses and evidence; founder approves all messages. Suggested schedule for approval: initial message, then two follow-ups roughly 4 and 9 business days later if no reply or stop condition. This cadence is a proposed default, not previously agreed or legally prescribed.
5. **Sales and first delivery:** qualify honestly; founder closes; signed scope and confirmed payment before custom work; founder-approved launch and client acceptance before recurring service begins under agreed terms.
6. **Expansion review:** one paying client plus actual delivery/support experience and explicit founder decision. Record unique prospects contacted, provider-accepted messages, bounces, opt-outs/complaints, positive/qualified replies, held qualified calls, customers, collected revenue, expense and founder hours. Opens are not a decision metric. One client is a learning milestone, not proof of scalable economics.

## Unresolved launch prerequisites

Actual host OS/specifications and uptime; domain and trademark/NC name checks; legal business identity and postal address; actual sender/provider acceptance; accounts/keys; calendar availability; bank/payment verification; signed client terms and privacy/retention/support allowances. These do not prevent prototyping with fictional data, but they block real sending, payment, or launch as appropriate. No need to buy large lead lists or select multiple models now.

## Official sources checked

- FTC CAN-SPAM guide: https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business
- Google Workspace prices: https://workspace.google.com/pricing
- Google Workspace AUP: https://workspace.google.com/terms/use_policy/
- Cloudflare Workers/D1 pricing: https://developers.cloudflare.com/workers/platform/pricing/
- Resend AUP: https://resend.com/legal/acceptable-use
- Stripe payment fees: https://stripe.com/pricing

Vendor checkout prices, taxes, policies, and limits must be rechecked before purchase. This research made no purchases, sent no outreach, created no production client service, and exercised no application tests.

## Supplementary verified research

- Workspace Starter flexible billing is $8.40/user/month versus $7 with annual commitment: https://knowledge.workspace.google.com/admin/billing/compare-flexible-and-annual-fixed-term-payment-plans . Prefer flexibility during validation; verify checkout.
- Resend Free lists 3,000 monthly emails with a 100/day ceiling; Pro starts at $20/month: https://resend.com/pricing . These quotas do not grant permission for cold outreach.
- Calendly Free includes one event type and one connected calendar: https://calendly.com/pricing . Suitable candidate for the founder's one sales-call type, pending configuration.
- Stripe Billing pay-as-you-go adds 0.7% of billing volume: https://stripe.com/billing/pricing . If combined with standard domestic-card fees, a $149 recurring charge costs approximately $5.66 before other applicable charges.
- OpenAI currently documents enforceable spend limits with possible delayed enforcement and overshoot: https://developers.openai.com/api/docs/guides/spend-limits . Use conservative local reservations and a lower provider threshold; do not rely on outdated claims that every provider budget is alert-only.
- Cloudflare Turnstile offers free production verification: https://developers.cloudflare.com/turnstile/plans/ . Rate limiting remains necessary.
- D1 Time Travel retention is 7 days on Free and 30 days on Paid: https://developers.cloudflare.com/d1/reference/time-travel/ . Destructive restore requires approval; document and exercise recovery.
- North Carolina assumed-name filing does not establish exclusive naming rights: https://www.sosnc.gov/frequently_asked_questions/by_title/_Assumed_Business_Names . Obtain an owner-specific tax determination rather than applying another business's SaaS ruling.
- OpenAI API data is not used for training by default, but ordinary abuse logs can retain content up to 30 days and feature-specific retention differs: https://developers.openai.com/api/docs/guides/your-data . Keep homeowner data out of model requests by default.
- Add keyboard operation, visible form labels, understandable errors, contrast and zoom to acceptance checks. Automated accessibility checks are insufficient by themselves: https://www.ada.gov/resources/web-guidance/ .

Additional design references: https://www.sqlite.org/howtocorrupt.html ; https://cheatsheetseries.owasp.org/cheatsheets/Multi_Tenant_Security_Cheat_Sheet.html ; https://www.ncleg.gov/enactedlegislation/statutes/html/bysection/chapter_75/gs_75-65.html . These inform implementation, not a compliance certification.
