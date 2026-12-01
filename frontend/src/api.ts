export interface Session {
  authenticated: boolean;
  manager: boolean;
  staffId: string;
  name: string;
  timeZone?: string;
}

export const employeeView = ['/employee','/demo/staff-hub/employee'].includes(location.pathname.replace(/\/$/, ''));

export function csrfToken() {
  const cookie = document.cookie.split('; ').find((part) => part.startsWith('csrftoken='));
  return cookie ? decodeURIComponent(cookie.slice('csrftoken='.length)) : '';
}

export function signIn() {
  location.assign('/accounts/login/?next=' + encodeURIComponent(location.pathname));
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public state?: unknown) { super(message); }
}

export async function request<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/v1/' + path, {
    method: data === undefined ? 'GET' : 'POST',
    credentials: 'same-origin', signal,
    headers: data === undefined ? {} : { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken() },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401) signIn();
    throw new ApiError(response.status, result?.error || 'The server could not complete this request.', result?.state);
  }
  if (!result) throw new Error('The server returned an unreadable response.');
  return result as T;
}