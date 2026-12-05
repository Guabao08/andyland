let session: Promise<string> | undefined;

async function csrfToken(): Promise<string> {
  if (!session) {
    session = fetch('/api/session', { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok || typeof payload.csrfToken !== 'string') {
          throw new Error(payload.error || 'Could not establish a local session. Try again.');
        }
        return payload.csrfToken as string;
      })
      .catch((error: unknown) => { session = undefined; throw error; });
  }
  return session;
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (method !== 'GET') {
    headers['Content-Type'] = 'application/json';
    headers['X-CSRF-Token'] = await csrfToken();
  }
  let response: Response;
  try {
    response = await fetch(path, {
      method, headers, credentials: 'same-origin', cache: 'no-store',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error('The local server is unavailable. Check that Oakspan is running, then try again.');
  }
  let payload: unknown;
  try { payload = await response.json(); }
  catch { throw new Error('The server returned an unreadable response. Reload or try again.'); }
  if (!response.ok) {
    if (response.status === 403) session = undefined;
    const message = payload && typeof payload === 'object' && 'error' in payload ? String(payload.error) : 'The request could not be saved. Try again.';
    throw new Error(message);
  }
  return payload as T;
}
