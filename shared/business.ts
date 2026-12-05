export function businessHost(value: string): string {
  try {
    return new URL(value).hostname.toLowerCase().replace(/^www\./u, '').replace(/\.$/u, '');
  } catch {
    return '';
  }
}
