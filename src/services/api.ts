// In-memory session token (never stored in localStorage/sessionStorage for XSS resilience)
let memoryToken: string | null = null;

export function setMemoryToken(token: string | null): void {
  memoryToken = token;
}

export function getMemoryToken(): string | null {
  return memoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'PennyWise-Client');
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (!response.ok) {
    let errMsg = `Request failed (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.error) errMsg = errBody.error;
    } catch {
      // ignore non-json errors
    }
    throw new ApiError(errMsg, response.status);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }
  return (await response.text()) as unknown as T;
}

export async function downloadCsvReport(month?: string): Promise<void> {
  const headers = new Headers({
    'X-Requested-With': 'PennyWise-Client',
  });
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const url = month
    ? `/api/finance/reports/export.csv?month=${encodeURIComponent(month)}`
    : '/api/finance/reports/export.csv';
  const res = await fetch(url, { headers, credentials: 'include' });
  if (!res.ok) {
    throw new Error('Failed to export CSV report.');
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = `pennywise-report-${month || 'all'}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}
