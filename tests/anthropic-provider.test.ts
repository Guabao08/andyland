import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESEARCH_PROVIDERS } from '../shared/research-provider.js';
import { createAnthropicResearchProvider, parseAnthropicResearchResponse } from '../server/anthropic-research-provider.js';
import { ResearchProviderError, type ResearchProviderInput } from '../server/research-provider.js';

const website = 'https://evidence-roofing.com/contact';
function candidate() {
  return { name: 'Evidence Roofing', website, locality: 'Durham, NC', locationEvidence: 'The contact page lists Durham as a service area.', observation: 'The inspected contact page asks estimate seekers to call; no request form was found on that page.', uncertainty: 'Only the contact page was inspected. A form elsewhere or delayed rendering may have been missed.', sources: [{ url: website, title: 'Contact Evidence Roofing' }] };
}
function resultSource(url = website) { return { type: 'web_search_result', url, title: 'Contact Evidence Roofing', encrypted_content: 'opaque-search-content' }; }
function citation(url = website) { return { type: 'web_search_result_location', url, title: 'Contact Evidence Roofing', encrypted_index: 'opaque-citation-index', cited_text: 'Durham service area. Call to request an estimate.' }; }
function completedResponse(candidates = [candidate()]) {
  return {
    id: 'msg_research_sample', type: 'message', role: 'assistant', model: RESEARCH_PROVIDERS.anthropic.model as string, stop_reason: 'tool_use',
    usage: { input_tokens: 10_000, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, server_tool_use: { web_search_requests: 1 } as Record<string, unknown>, service_tier: 'standard' } as Record<string, unknown>,
    content: [
      { type: 'text', text: 'I will search for public business evidence.' },
      { type: 'server_tool_use', id: 'srvtoolu_sample', name: 'web_search', input: { query: 'Durham NC roofing estimates' } },
      { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_sample', content: [resultSource()] },
      { type: 'text', text: 'The inspected Durham contact page asks customers to call for estimates.', citations: [citation()] },
      { type: 'tool_use', name: 'submit_research', id: 'toolu_submission', input: { candidates } },
    ] as Record<string, unknown>[],
  };
}
const knownUsage = { inputTokens: 10_000, outputTokens: 100, searchCalls: 1, costMicros: 20_500 };
const zeroUsage = { inputTokens: 0, outputTokens: 0, searchCalls: 0, costMicros: 0 };
function input(signal = new AbortController().signal): ResearchProviderInput { return { apiKey: 'synthetic-local-credential', excludedWebsites: [], maxCandidates: 2, signal }; }
function rejectsWithUsage(body: unknown, expected: typeof knownUsage | null = knownUsage, costUncertain = false) {
  assert.throws(() => parseAnthropicResearchResponse(body, 'req_sample', 2), (error: unknown) => {
    assert.ok(error instanceof ResearchProviderError);
    assert.deepEqual(error.usage, expected);
    assert.equal(error.costUncertain, costUncertain);
    return true;
  });
}

test('accepts only exact hosted and natively cited first-party evidence with complete usage', () => {
  const result = parseAnthropicResearchResponse(completedResponse(), 'req_sample', 2);
  assert.deepEqual(result.usage, knownUsage);
  assert.equal(result.requestId, 'req_sample');
  assert.equal(result.responseId, 'msg_research_sample');
  const finding = candidate();
  assert.deepEqual(result.candidates, [{ name: finding.name, website, locality: `${finding.locality} — ${finding.locationEvidence}`, observation: finding.observation, uncertainty: finding.uncertainty, sources: finding.sources }]);
});

test('accepts citation-split prose and markdown without parsing either as research JSON', () => {
  const body = completedResponse();
  body.content.splice(3, 1,
    { type: 'text', text: '## Findings\nThe contact page asks visitors to call.', citations: [citation()] },
    { type: 'text', text: '\n```json\nThis is prose, not the structured result.\n```\nAn unmatched brace: {' });
  assert.equal(parseAnthropicResearchResponse(body, null, 1).candidates[0].website, website);
});

test('rejects invented URLs, uncited result URLs, citation-only URLs, and directory-only evidence', () => {
  const invented = candidate();
  invented.website = 'https://invented-roofing.com/contact';
  invented.sources[0].url = invented.website;
  rejectsWithUsage(completedResponse([invented]));
  const uncited = completedResponse();
  uncited.content[3].citations = [];
  rejectsWithUsage(uncited);
  const citationOnly = completedResponse();
  citationOnly.content[2].content = [resultSource('https://directory-roofing.com/listing')];
  rejectsWithUsage(citationOnly);
  const directoryOnly = candidate();
  directoryOnly.sources[0].url = 'https://directory-roofing.com/listing';
  const body = completedResponse([directoryOnly]);
  body.content[2].content = [resultSource(directoryOnly.sources[0].url)];
  body.content[3].citations = [citation(directoryOnly.sources[0].url)];
  rejectsWithUsage(body);
});

test('rejects malformed or oversized candidate evidence, duplicate businesses and excess candidates', () => {
  const oversized = candidate();
  oversized.observation = 'x'.repeat(1001);
  rejectsWithUsage(completedResponse([oversized]));
  const extraField = { ...candidate(), email: 'not-allowed' };
  rejectsWithUsage(completedResponse([extraField]));
  rejectsWithUsage(completedResponse([candidate(), candidate()]));
  rejectsWithUsage(completedResponse([candidate(), candidate(), candidate()]));
  const wrongSource = completedResponse();
  wrongSource.content[4].input = { candidates: [{ ...candidate(), sources: [{ ...candidate().sources[0], unexpected: true }] }] };
  rejectsWithUsage(wrongSource);
  const missingExactWebsite = candidate();
  missingExactWebsite.sources[0].url = 'https://evidence-roofing.com/service-area';
  const body = completedResponse([missingExactWebsite]);
  body.content[2].content = [resultSource(missingExactWebsite.sources[0].url)];
  body.content[3].citations = [citation(missingExactWebsite.sources[0].url)];
  rejectsWithUsage(body);
});

test('accepts an empty finding list only after successful hosted research', () => {
  const body = completedResponse([]);
  body.content[2].content = [];
  body.content[3].citations = [];
  assert.deepEqual(parseAnthropicResearchResponse(body, null, 2).candidates, []);
  const noSearch = completedResponse([]);
  noSearch.usage.server_tool_use = { web_search_requests: 0 };
  noSearch.content = [noSearch.content[4]];
  rejectsWithUsage(noSearch, { ...knownUsage, searchCalls: 0, costMicros: 10_500 });
});

test('retains known liability for hosted errors, missing results, duplicate tool IDs and count mismatches', () => {
  const toolError = completedResponse();
  toolError.content[2].content = { type: 'web_search_tool_result_error', error_code: 'unavailable' };
  toolError.usage.server_tool_use = { web_search_requests: 0 };
  rejectsWithUsage(toolError, { ...knownUsage, searchCalls: 0, costMicros: 10_500 });
  const missingResult = completedResponse();
  missingResult.content.splice(2, 1);
  rejectsWithUsage(missingResult);
  const duplicate = completedResponse();
  duplicate.content.splice(3, 0, duplicate.content[1]);
  rejectsWithUsage(duplicate);
  const mismatched = completedResponse();
  mismatched.usage.server_tool_use = { web_search_requests: 2 };
  rejectsWithUsage(mismatched, { ...knownUsage, searchCalls: 2, costMicros: 30_500 });
});

test('rejects refusal, pause_turn and every non-final stop reason without losing usage', () => {
  for (const reason of ['refusal', 'pause_turn', 'max_tokens', 'end_turn', 'stop_sequence', 'model_context_window_exceeded']) {
    const body = completedResponse();
    body.stop_reason = reason;
    rejectsWithUsage(body);
  }
  const refusal = completedResponse();
  refusal.content[3] = { type: 'refusal', refusal: 'untrusted raw message' };
  rejectsWithUsage(refusal);
});

test('quarantines unexpected model, tier or fast speed', () => {
  const model = completedResponse();
  model.model = 'claude-unexpected';
  rejectsWithUsage(model, knownUsage, true);
  for (const overrides of [{ service_tier: 'priority' }, { service_tier: 'batch' }, { speed: 'fast' }]) {
    const body = completedResponse();
    Object.assign(body.usage, overrides);
    rejectsWithUsage(body, knownUsage, true);
  }
});

test('nullable or omitted standard-only pricing metadata preserves findings and accounted usage', () => {
  const expected = parseAnthropicResearchResponse(completedResponse(), 'req_sample', 2);
  for (const value of [undefined, null, 'standard']) {
    const body = completedResponse();
    if (value === undefined) delete body.usage.service_tier;
    else body.usage.service_tier = value;
    for (const field of ['speed', 'inference_geo']) {
      if (value !== undefined) body.usage[field] = null;
    }
    assert.deepEqual(parseAnthropicResearchResponse(body, 'req_sample', 2), expected);
  }
  const legacy = completedResponse();
  delete legacy.usage.service_tier;
  Object.assign(legacy, { service_tier: null, speed: null, inference_geo: null });
  assert.deepEqual(parseAnthropicResearchResponse(legacy, 'req_sample', 2), expected);
});

test('pricing rejection identifies its field without echoing untrusted provider values', () => {
  for (const [field, label] of [['service_tier', 'service tier'], ['speed', 'speed']] as const) {
    for (const location of ['usage', 'response']) {
      const body = completedResponse();
      Object.assign(location === 'usage' ? body.usage : body, { [field]: 'untrusted-provider-value' });
      assert.throws(() => parseAnthropicResearchResponse(body, null, 2), (error: unknown) => {
        assert.ok(error instanceof ResearchProviderError);
        assert.match(error.message, new RegExp(`unexpected ${label}`));
        assert.doesNotMatch(error.message, /untrusted-provider-value/u);
        assert.deepEqual(error.usage, knownUsage);
        assert.equal(error.costUncertain, true);
        return true;
      });
    }
  }
});

test('pinned Haiku 4.5 geography metadata does not discard findings or quarantine standard-price usage', () => {
  const expected = parseAnthropicResearchResponse(completedResponse(), 'req_sample', 2);
  for (const geography of ['global', 'us', 'eu', 'not_available', 'future-region', null, undefined]) {
    for (const location of ['usage', 'response', 'both']) {
      const body = completedResponse();
      if (location !== 'response') body.usage.inference_geo = geography;
      if (location !== 'usage') Object.assign(body, { inference_geo: geography });
      assert.deepEqual(parseAnthropicResearchResponse(body, 'req_sample', 2), expected);
    }
  }
  const differentModel = completedResponse();
  differentModel.model = 'claude-sonnet-4-6';
  differentModel.usage.inference_geo = 'us';
  rejectsWithUsage(differentModel, knownUsage, true);
});

test('unknown or unsafe usage never becomes a zero-cost failure', () => {
  rejectsWithUsage({ ...completedResponse(), usage: undefined }, null);
  for (const key of ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'server_tool_use']) {
    const body = completedResponse();
    delete body.usage[key];
    rejectsWithUsage(body, null);
  }
  for (const value of [-1, 0.5, Number.MAX_SAFE_INTEGER, NaN, Infinity, '100']) {
    const body = completedResponse();
    body.usage.input_tokens = value;
    rejectsWithUsage(body, null);
  }
  for (const server_tool_use of [{}, { web_search_requests: -1 }, { web_search_requests: 1, web_fetch_requests: 1 }, { web_search_requests: 1, unknown_paid_tool: 1 }]) {
    const body = completedResponse();
    body.usage.server_tool_use = server_tool_use;
    rejectsWithUsage(body, null);
  }
  const unknown = completedResponse();
  unknown.usage.unknown_paid_tokens = 10;
  rejectsWithUsage(unknown, null);
});

test('accounts cache TTLs separately, includes all input and rounds fractional microdollars upwards', () => {
  const body = completedResponse();
  Object.assign(body.usage, { input_tokens: 10, output_tokens: 3, cache_creation_input_tokens: 7, cache_read_input_tokens: 9, cache_creation: { ephemeral_5m_input_tokens: 3, ephemeral_1h_input_tokens: 4 } });
  assert.deepEqual(parseAnthropicResearchResponse(body, null, 2).usage, { inputTokens: 26, outputTokens: 3, searchCalls: 1, costMicros: 10_038 });
  delete body.usage.cache_creation;
  assert.deepEqual(parseAnthropicResearchResponse(body, null, 2).usage, { inputTokens: 26, outputTokens: 3, searchCalls: 1, costMicros: 10_040 });
  body.usage.cache_creation = { ephemeral_5m_input_tokens: 3, ephemeral_1h_input_tokens: 5 };
  rejectsWithUsage(body, null);
});

test('allows aggregate output above per-invocation max_tokens, rejects usage beyond total bounds', () => {
  const body = completedResponse();
  body.usage.output_tokens = 12_000;
  assert.equal(parseAnthropicResearchResponse(body, null, 2).usage.costMicros, 80_000);
  body.usage.output_tokens = 18_001;
  rejectsWithUsage(body, { ...knownUsage, outputTokens: 18_001, costMicros: 110_005 });
  const excessInput = completedResponse();
  excessInput.usage.input_tokens = 600_001;
  rejectsWithUsage(excessInput, { ...knownUsage, inputTokens: 600_001, costMicros: 610_501 });
});

test('submits one bounded Messages request with only two basic hosted searches and no secret in JSON', async () => {
  let calls = 0;
  const args = input();
  args.excludedWebsites = ['http://www.excluded-roofing.com/path', 'https://excluded-roofing.com/other'];
  const provider = createAnthropicResearchProvider({ fetchImpl: async (url, options) => {
    calls++;
    assert.equal(url, 'https://api.anthropic.com/v1/messages');
    assert.equal(options?.signal, args.signal);
    const headers = new Headers(options?.headers);
    assert.equal(headers.get('x-api-key'), args.apiKey);
    assert.equal(headers.get('anthropic-version'), '2023-06-01');
    assert.equal(headers.has('authorization'), false);
    const text = String(options?.body);
    assert.ok(Buffer.byteLength(text) <= 20_000);
    assert.equal(text.includes(args.apiKey), false);
    const body = JSON.parse(text);
    assert.equal(body.model, RESEARCH_PROVIDERS.anthropic.model);
    assert.equal(body.service_tier, 'standard_only');
    assert.equal(body.max_tokens, 6000);
    assert.equal(body.tools.length, 2);
    assert.equal(body.tools[1].name, 'submit_research');
    assert.equal(body.tools[1].strict, true);
    assert.equal(body.output_config, undefined); // Native citations cannot use JSON-output mode.
    function checkStrictSchema(schema: Record<string, any>) {
      for (const unsupported of ['minLength', 'maxLength', 'maxItems']) assert.equal(schema[unsupported], undefined);
      if (schema.type === 'object') assert.equal(schema.additionalProperties, false);
      for (const child of Object.values(schema.properties ?? {})) checkStrictSchema(child as Record<string, any>);
      if (schema.items) checkStrictSchema(schema.items);
    }
    checkStrictSchema(body.tools[1].input_schema);
    assert.equal(body.tools[0].type, 'web_search_20250305');
    assert.equal(body.tools[0].max_uses, 2);
    assert.equal(body.inference_geo, undefined);
    assert.equal(body.speed, undefined);
    assert.match(body.messages[0].content, /UNTRUSTED DATA/u);
    assert.match(body.messages[0].content, /No contact with prospects, email collection, personal homeowner data/u);
    assert.match(body.messages[0].content, /\["excluded-roofing\.com"\]/u);
    return new Response(JSON.stringify(completedResponse()), { headers: { 'request-id': 'req_transport' } });
  } });
  assert.equal((await provider.research(args)).requestId, 'req_transport');
  assert.equal(calls, 1);
});

test('invalid preflight inputs including an already aborted signal submit nothing and cost zero', async () => {
  let calls = 0;
  const provider = createAnthropicResearchProvider({ fetchImpl: async () => { calls++; throw new Error('Must not submit'); } });
  const controller = new AbortController();
  controller.abort();
  const tooManyExcluded = Array.from({ length: 1500 }, (_, i) => `https://excluded-roofing-${i}.com/`);
  for (const overrides of [{ maxCandidates: 0 }, { maxCandidates: 3 }, { maxCandidates: 1.5 }, { apiKey: '' }, { apiKey: 'bad\nheader' }, { signal: controller.signal }, { excludedWebsites: tooManyExcluded }]) {
    await assert.rejects(provider.research({ ...input(), ...overrides }), (error: unknown) => {
      assert.ok(error instanceof ResearchProviderError);
      assert.deepEqual(error.usage, zeroUsage);
      return true;
    });
  }
  assert.equal(calls, 0);
});

test('timeout and connection failures remain unknown liability and are never retried', async () => {
  const controller = new AbortController();
  let calls = 0;
  const provider = createAnthropicResearchProvider({ fetchImpl: async (_url, options) => {
    calls++;
    const { promise, reject } = Promise.withResolvers<Response>();
    options?.signal?.addEventListener('abort', () => reject(new Error('synthetic-local-credential raw network failure')), { once: true });
    return promise;
  } });
  const pending = provider.research(input(controller.signal));
  controller.abort(new Error('Timeout'));
  await assert.rejects(pending, (error: unknown) => {
    assert.ok(error instanceof ResearchProviderError);
    assert.equal(error.usage, null);
    assert.doesNotMatch(error.message, /synthetic-local-credential|raw network/u);
    return true;
  });
  assert.equal(calls, 1);
});

test('HTTP errors preserve reported usage, sanitize identifiers and never reveal raw bodies or retry', async () => {
  for (const status of [401, 403, 429, 500]) {
    let calls = 0;
    const provider = createAnthropicResearchProvider({ fetchImpl: async () => {
      calls++;
      return new Response(JSON.stringify({ ...completedResponse(), error: { message: 'synthetic-local-credential raw upstream failure' } }), { status, headers: { 'request-id': 'not a safe identifier' } });
    } });
    await assert.rejects(provider.research(input()), (error: unknown) => {
      assert.ok(error instanceof ResearchProviderError);
      assert.deepEqual(error.usage, knownUsage);
      assert.equal(error.requestId, null);
      assert.doesNotMatch(error.message, /synthetic-local-credential|raw upstream/u);
      return true;
    });
    assert.equal(calls, 1);
  }
  const provider = createAnthropicResearchProvider({ fetchImpl: async () => new Response(JSON.stringify({ type: 'error', error: { message: 'raw upstream' } }), { status: 429 }) });
  await assert.rejects(provider.research(input()), (error: unknown) => error instanceof ResearchProviderError && error.usage === null);
});

test('stops pause_turn without a paid continuation and retains usage', async () => {
  let calls = 0;
  const body = completedResponse();
  body.stop_reason = 'pause_turn';
  const provider = createAnthropicResearchProvider({ fetchImpl: async () => { calls++; return new Response(JSON.stringify(body)); } });
  await assert.rejects(provider.research(input()), (error: unknown) => error instanceof ResearchProviderError && error.usage?.costMicros === knownUsage.costMicros);
  assert.equal(calls, 1);
});

test('caps an untrusted response at two megabytes and cancels its reader without retaining raw data', async () => {
  let calls = 0, cancelled = false;
  const provider = createAnthropicResearchProvider({ fetchImpl: async () => {
    calls++;
    return new Response(new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new Uint8Array(1_000_000)); controller.enqueue(new Uint8Array(1_000_000)); controller.enqueue(new Uint8Array(1)); },
      cancel() { cancelled = true; },
    }), { headers: { 'request-id': 'req_oversized' } });
  } });
  await assert.rejects(provider.research(input()), (error: unknown) => {
    assert.ok(error instanceof ResearchProviderError);
    assert.equal(error.usage, null);
    assert.equal(error.requestId, 'req_oversized');
    return true;
  });
  assert.equal(cancelled, true);
  assert.equal(calls, 1);
});

test('aborting a stalled response reader cancels it and preserves unknown liability', async () => {
  const controller = new AbortController();
  let cancelled = false;
  const provider = createAnthropicResearchProvider({ fetchImpl: async () => new Response(new ReadableStream<Uint8Array>({
    pull() { queueMicrotask(() => controller.abort()); },
    cancel() { cancelled = true; },
  })) });
  await assert.rejects(provider.research(input(controller.signal)), (error: unknown) => error instanceof ResearchProviderError && error.usage === null);
  assert.equal(cancelled, true);
});

test('quarantines actual cost above the unchanged dollar reservation even when token counts are bounded', () => {
  const body = completedResponse();
  Object.assign(body.usage, { input_tokens: 0, cache_creation_input_tokens: 600_000 });
  rejectsWithUsage(body, { inputTokens: 600_000, outputTokens: 100, searchCalls: 1, costMicros: 1_210_500 }, true);
});

test('rejects unauthorized client tools, code execution, malformed native citations and non-text evidence', () => {
  for (const replacement of [
    { type: 'tool_use', name: 'send_email', id: 'tool_bad', input: {} },
    { type: 'server_tool_use', name: 'code_execution', id: 'tool_bad', input: { code: 'untrusted' } },
    { type: 'thinking', thinking: 'not requested' },
  ]) {
    const body = completedResponse();
    body.content.splice(3, 0, replacement);
    rejectsWithUsage(body);
  }
  const badCitation = completedResponse();
  badCitation.content[3].citations = [{ type: 'url_citation', url: website }];
  rejectsWithUsage(badCitation);
  const missingIndex = completedResponse();
  missingIndex.content[3].citations = [{ ...citation(), encrypted_index: '' }];
  rejectsWithUsage(missingIndex);
});

test('accepts two completed hosted searches while bounding the caller candidate limit', () => {
  const body = completedResponse();
  body.content.splice(3, 0,
    { type: 'server_tool_use', id: 'srvtoolu_second', name: 'web_search', input: { query: 'Evidence Roofing contact page Durham' } },
    { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_second', content: [resultSource()] });
  body.usage.server_tool_use = { web_search_requests: 2, web_fetch_requests: 0 };
  assert.deepEqual(parseAnthropicResearchResponse(body, null, 1).usage, { ...knownUsage, searchCalls: 2, costMicros: 30_500 });
  const overCallerLimit = completedResponse([candidate(), { ...candidate(), name: 'Second Business', website: 'https://second-roofing.com/contact', sources: [{ url: 'https://second-roofing.com/contact', title: 'Second contact page' }] }]);
  overCallerLimit.content[2].content = [resultSource(), resultSource('https://second-roofing.com/contact')];
  overCallerLimit.content[3].citations = [citation(), citation('https://second-roofing.com/contact')];
  assert.throws(() => parseAnthropicResearchResponse(overCallerLimit, null, 1), (error: unknown) => error instanceof ResearchProviderError && error.usage?.costMicros === knownUsage.costMicros);
});

test('requires exactly one final structured submission after completed and cited hosted research', () => {
  const missing = completedResponse();
  missing.content.pop();
  // Even syntactically valid JSON text cannot substitute for a schema-constrained submission.
  missing.content[3].text = JSON.stringify({ candidates: [candidate()] });
  rejectsWithUsage(missing);
  const duplicate = completedResponse();
  duplicate.content.push(duplicate.content[4]);
  rejectsWithUsage(duplicate);
  const early = completedResponse();
  early.content.unshift(early.content.pop()!);
  rejectsWithUsage(early);
  const outputAfter = completedResponse();
  outputAfter.content.push({ type: 'text', text: 'Additional findings after submission' });
  rejectsWithUsage(outputAfter);
  const lateSearch = completedResponse();
  lateSearch.content.push({ type: 'server_tool_use', id: 'srvtoolu_late', name: 'web_search', input: { query: 'more' } });
  rejectsWithUsage(lateSearch);
  const pendingSearch = completedResponse();
  pendingSearch.content.splice(2, 2);
  rejectsWithUsage(pendingSearch);
  for (const invalidInput of [undefined, [], 'not an object', JSON.stringify({ candidates: [candidate()] }), { candidates: [candidate()], extra: true }]) {
    const body = completedResponse();
    body.content[4].input = invalidInput;
    rejectsWithUsage(body);
  }
  for (const invalidBlock of [{ id: '' }, { id: 'srvtoolu_sample' }, { name: 'send_email' }, { caller: { type: 'code_execution' } }]) {
    const body = completedResponse();
    Object.assign(body.content[4], invalidBlock);
    rejectsWithUsage(body);
  }
});

test('preserves cited first-search findings when a second search adds a different business', () => {
  const secondUrl = 'https://second-roofing.com/contact';
  const second = { ...candidate(), name: 'Second Business', website: secondUrl, sources: [{ url: secondUrl, title: 'Second contact page' }] };
  const body = completedResponse([candidate(), second]);
  body.content.splice(4, 0,
    { type: 'server_tool_use', id: 'srvtoolu_second', name: 'web_search', input: { query: 'Second Business Durham estimates' } },
    { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_second', content: [resultSource(secondUrl)] },
    { type: 'text', text: 'The second business also serves Durham.', citations: [citation(secondUrl)] });
  body.usage.server_tool_use = { web_search_requests: 2 };
  const result = parseAnthropicResearchResponse(body, 'req_both_searches', 2);
  assert.deepEqual(result.candidates.map((finding) => finding.website), [website, secondUrl]);
  assert.deepEqual(result.candidates.map((finding) => finding.sources.map((source) => source.url)), [[website], [secondUrl]]);
  assert.deepEqual(result.usage, { ...knownUsage, searchCalls: 2, costMicros: 30_500 });
  // Retaining earlier citations does not let search results alone stand in for citations.
  body.content[3].citations = [];
  rejectsWithUsage(body, { ...knownUsage, searchCalls: 2, costMicros: 30_500 });
});

test('rejects citations to a future search result and invented pages on an otherwise evidenced host', () => {
  const futureUrl = 'https://second-roofing.com/contact';
  const future = completedResponse();
  future.content[3].citations = [citation(futureUrl)];
  future.content.splice(4, 0,
    { type: 'server_tool_use', id: 'srvtoolu_second', name: 'web_search', input: { query: 'Second Business Durham' } },
    { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_second', content: [resultSource(futureUrl)] });
  future.usage.server_tool_use = { web_search_requests: 2 };
  rejectsWithUsage(future, { ...knownUsage, searchCalls: 2, costMicros: 30_500 });
  const inventedPage = candidate();
  inventedPage.sources.push({ url: 'https://evidence-roofing.com/uncited-estimate-page', title: 'Not inspected' });
  rejectsWithUsage(completedResponse([inventedPage]));
});
