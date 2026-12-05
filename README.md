# Oakspan Systems — Agency HQ

Local, office-first business-management game for the first roofing-agency pilot. Working business name only; not legally cleared.

## Run

Requires Node.js 22.13+ (SQLite support) and npm.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:4318. The server binds to loopback only. Do not expose it with a tunnel, public proxy, or shared-machine account.

```sh
npm run build
npm start
```

The production command serves the built dashboard, not a public production client service. Internal operations stop when this personal computer sleeps.

## Initial implementation

- Persistent prospects and evidence, qualification, suppression.
- Draft review and approval; approval is not sending.
- Original pixel-art oak woodland headquarters with eight clickable department rooms, agent portraits, a resource HUD, and a first-client quest campaign.
- Budget/readiness visibility, pause control and audit history.
- Fictional roofing request form and request-status management.
- Bounded, research-only Anthropic worker by default, with explicit OpenAI selection, cited candidate review and a durable spending ledger.

## Playing the agency

Start at **Agency floor**. Enter a room to use its real tools, then return to the building. The command room collects founder decisions; Scout’s research lab holds bounded runs and candidate review; the map room holds prospect evidence and qualification; the comms studio holds drafts and exact-version approvals; the sales office surfaces qualified/booked opportunities; the workshop opens the working fictional client demo; the treasury holds pause, budgets and readiness; the archive shows saved events and research history.

Only Scout has an implemented autonomous worker. Other characters identify manual tools or unconfigured capabilities, not pretend employees doing background work. Entering a room never spends money. Levels never bypass permissions. The first-client quests derive XP from distinct saved milestones, not messages sent, clicks, fictional demo requests, or time spent. XP is recalculated from the current records and may change when the evidence changes. “Won” is a saved prospect status, not proof of payment or a revenue counter.

Original room, character, and forest-canopy PNGs live in `public/game/`; `scripts/create_game_art.py` regenerates them with Pillow. The headquarters uses evergreen work surfaces and warm oak trim. Pixelify Sans and Manrope are self-hosted package fonts. The separate `/demo` remains a light client-facing fictional preview.

The app starts without real prospects. Use fictional details when exploring. `/demo` is local-only and must not collect real homeowner information. It sends no confirmation or notification emails.

The dashboard works without credentials. Paid research defaults to Anthropic hosted web search; OpenAI requires explicit selection and never runs as a paid fallback. Email, payments and deployments remain disconnected. Research never contacts a business, submits a website form, or qualifies a lead automatically.

## Set up research

1. Use your [Anthropic Console API key](https://platform.claude.com/settings/keys) and API credit balance. A Claude or ChatGPT subscription does not provide API credits. Existing Anthropic credits do not increase Oakspan's spending limits. Disable automatic recharge and set provider budget alerts where available; alerts are not hard spending stops. Oakspan does not fetch your provider balance or verify the reported $240 credit balance.
2. In your own terminal, from this project directory, run:

   ```sh
   npm run setup:research
   npm run setup:research -- --status
   ```

   On macOS, paste the key into the native hidden password prompt. It is stored in your account's provider-specific Keychain entry, not the repository, dashboard, command arguments, or chat. Keychain access may require macOS approval. An existing `ANTHROPIC_API_KEY` environment variable overrides Anthropic Keychain, including an empty/invalid value. Other operating systems require the selected provider's environment variable through a local secret manager. Do not paste keys into chat.
3. Enter **Research lab**, recheck the provider, and explicitly authorize the first run: up to ten candidates, with a $3 run limit. No paid API call occurs during credential setup or status checks. “Configured” means a locally available key, not verified API access.
4. Review cited pages, locality, observations and uncertainty. Accept with your verification notes to create a discovered prospect, or reject. Neither action sends outreach.

The worker stays available while the server is running. Daily scheduling is a separate opt-in; it does not run automatically at installation. Keep this computer awake and the server process running. No login/boot service is installed. The entire initial pilot stops at ten distinct saved candidates, including accepted/rejected records; it does not silently replace rejections or expand the pilot.

Each API request reserves $1 before dispatch. The default run authorizes at most $3, and tracked research is capped at $75 per UTC month. Known usage settles to a cost estimate using model tokens and search calls; resolved incidents conservatively allocate their entire held amount. Neither is an invoice-confirmed actual. These limits cover this worker, not unrelated API use, taxes, changing provider prices, domains, mailboxes, or other services. The $250 total operating ceiling remains a planning figure, not a consolidated billing integration.

Pause prevents the next paid request; a submitted request may finish and be billed. Interrupted/ambiguous requests retain their reservation and block further research, with no automatic paid retry. Outstanding unknown liabilities do not disappear at month rollover. After checking provider usage, the founder can enter investigation notes and close an incident in the research lab. Closure charges the full held amount conservatively, keeps the schedule off, and never retries the request. Any later run needs new authorization. Never delete the data directory to bypass a spending gate.

Anthropic uses pinned `claude-haiku-4-5-20251001` with Messages API `web_search_20250305`, at most two searches and 6,000 output tokens per model invocation. Hosted searches can produce up to three invocations in one request, so accounting allows 18,000 aggregate output tokens and counts cache and search usage. Standard Haiku 4.5 rates are $1 per million uncached input tokens, $5 per million output tokens and $10 per thousand searches; cache creation/read tokens are priced separately. Sources: [web search](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool), [pricing](https://platform.claude.com/docs/en/about-claude/pricing).

Research findings are submitted through a schema-constrained, data-only result tool rather than parsed from the model's prose. Native cited evidence and completed hosted-search URLs must still support every saved source. The result tool never executes outreach or another request; malformed submissions stop the run and retain reported costs without an automatic retry. See [strict tool use](https://platform.claude.com/docs/en/agents-and-tools/tool-use/strict-tool-use).

To use OpenAI instead, explicitly select it for both credential setup and server startup:

```sh
OAKSPAN_RESEARCH_PROVIDER=openai npm run setup:research
OAKSPAN_RESEARCH_PROVIDER=openai npm run dev
```

OpenAI uses `OPENAI_API_KEY` or its own separate Keychain entry, pinned `gpt-5.4-mini-2026-03-17`, and Responses API `web_search` with two tool calls and 6,000 output tokens per request. No provider fallback or paid automatic retry exists. Invalid provider selections fail at startup. Switching provider/model disables scheduling and closes old active run authorizations; outstanding uncertain calls retain their liability and block further work. Existing monthly spend and the ten-candidate pilot remain shared, not reset. Sources: [model support](https://developers.openai.com/api/docs/models/gpt-5.4-mini), [web search](https://developers.openai.com/api/docs/guides/tools-web-search), [pricing](https://developers.openai.com/api/docs/pricing).

Evidence is AI-generated and must be checked; a cited URL is not proof that a form is absent, a company is independent, or revenue is being lost.

To remove the selected provider's stored Keychain credential: `npm run setup:research -- --remove` (prefix `OAKSPAN_RESEARCH_PROVIDER=openai` for OpenAI). This does not revoke the provider key or clear an environment override; revoke it in the provider account if compromised.

## Storage and security

Local SQLite state is stored under `data/` by default; `OAKSPAN_DATA_DIR` selects another directory. It is excluded from Git. `PORT` overrides 4318. Keep the machine and its account protected; local session/CSRF controls do not replace OS-level isolation from malicious local software.

Before entering real business data, establish encrypted backups and retention rules. Hosted client authentication, notifications, opt-out processing, independent uptime, provider permission, domain authentication, postal address, contract/payment and privacy terms remain launch prerequisites.

## Product decisions

See `PRODUCT.md`, `DESIGN.md`, and `oakspan-research/recommendations.md`. The initial target is ten manually reviewed independent roofers around Durham. Every pilot outgoing message requires founder approval; no live sending exists in this release.

## Verification

`npm test` covers HTTP session/CSRF gates, exact-version approvals, suppression, sourced contacts, qualification, provider selection and isolated credentials, missing-credential authorization, research reservations/monthly limits, provider-switch authorization revocation, uncertain-cost recovery, Anthropic/OpenAI source and usage validation, scheduling, pause, and duplicate-worker/crash ownership. Tests use isolated temporary SQLite databases and synthetic provider boundaries; they never contact prospects or paid services. `npm run build` checks the server, setup script and frontend types, then builds the dashboard. Live API compatibility and billing require a locally configured key and a separately authorized run.

Node 22 currently emits an experimental warning for `node:sqlite`; this is expected and is not suppressed.