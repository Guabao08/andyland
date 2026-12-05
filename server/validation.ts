export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export type Input = Record<string, unknown>;

export function objectInput(value: unknown, allowed: readonly string[]): Input {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'A JSON object is required.');
  }
  const input = value as Input;
  if (Object.keys(input).some((key) => !allowed.includes(key))) {
    throw new ApiError(400, 'The request contains an unsupported field.');
  }
  return input;
}

export function text(input: Input, key: string, maximum: number, required = true): string {
  const value = input[key];
  if (!required && (value === undefined || value === '')) return '';
  if (typeof value !== 'string') throw new ApiError(400, `${key} must be text.`);
  const result = value.trim();
  if ((required && !result) || result.length > maximum || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(result)) {
    throw new ApiError(400, `${key} must contain ${required ? '1' : '0'}–${maximum} valid characters.`);
  }
  return result;
}

export function email(input: Input, required = true): string {
  const value = text(input, 'email', 254, required).toLowerCase();
  if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value)) {
    throw new ApiError(400, 'Provide a valid email address.');
  }
  return value;
}

export function website(input: Input): string {
  const value = text(input, 'website', 2048);
  let url: URL;
  try { url = new URL(value); } catch { throw new ApiError(400, 'Website must be a complete http or https URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) {
    throw new ApiError(400, 'Website must be an http or https URL without credentials.');
  }
  url.hash = '';
  return url.href;
}

export function choice<T extends string>(input: Input, key: string, choices: readonly T[]): T {
  const value = input[key];
  if (typeof value !== 'string' || !choices.includes(value as T)) {
    throw new ApiError(400, `${key} must be one of: ${choices.join(', ')}.`);
  }
  return value as T;
}

export const stages = ['discovered', 'reviewed', 'qualified', 'booked', 'won', 'lost', 'suppressed'] as const;
export const qualificationKeys = ['decisionMaker', 'problem', 'demoInterest', 'paidInterest', 'priceAcknowledged'] as const;
export type Qualification = Record<(typeof qualificationKeys)[number], boolean>;

export function qualification(input: Input): Qualification {
  const values = objectInput(input.qualification, qualificationKeys);
  if (qualificationKeys.some((key) => values[key] !== true)) {
    throw new ApiError(400, 'Qualification requires all five criteria confirmed with supporting evidence.');
  }
  return Object.fromEntries(qualificationKeys.map((key) => [key, true])) as Qualification;
}
