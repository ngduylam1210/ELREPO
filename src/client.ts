import { useEffect, useState } from 'react';

export class RequestError extends Error {
  readonly code: string;
  readonly retryAt?: string;

  constructor(code: string, retryAt?: string) {
    super(code);
    this.code = code;
    this.retryAt = retryAt;
  }
}

export function useRequest<T>(url: string | null, retry = 0) {
  const [state, setState] = useState<{ url: string; retry: number; data?: T; error?: RequestError }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(url, { signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new RequestError(body.error ?? 'unexpected', body.retryAt);
        setState({ url, retry, data: body as T });
      } catch (error) {
        if (controller.signal.aborted) return;
        setState({ url, retry, error: error instanceof RequestError ? error : new RequestError('network') });
      }
    })();
    return () => controller.abort();
  }, [url, retry]);
  const current = state?.url === url && state.retry === retry ? state : undefined;
  return { data: current?.data, error: current?.error, loading: Boolean(url && !current) };
}

export function useStored<T>(key: string, fallback: T, validate: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? 'null');
      return validate(stored) ? stored : fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Có thể bị chặn bởi trình duyệt. */ }
  }, [key, value]);
  return [value, setValue] as const;
}
