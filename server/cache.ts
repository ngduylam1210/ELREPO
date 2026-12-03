export class Cache {
  private values = new Map<string, { data: unknown; expires: number }>();
  private pending = new Map<string, Promise<unknown>>();

  private capacity: number;
  private sharePending: boolean;

  constructor(capacity = 300, sharePending = true) {
    this.capacity = capacity;
    this.sharePending = sharePending;
  }

  async get<T>(key: string, duration: number, load: () => Promise<T>): Promise<T> {
    const cached = this.values.get(key);
    if (cached && cached.expires > Date.now()) return cached.data as T;
    const pending = this.sharePending ? this.pending.get(key) : undefined;
    if (pending) return pending as Promise<T>;

    const request = Promise.resolve().then(load).then(data => {
      this.values.delete(key);
      this.values.set(key, { data, expires: Date.now() + duration });
      if (this.values.size > this.capacity) this.values.delete(this.values.keys().next().value!);
      return data;
    }).finally(() => { if (this.sharePending) this.pending.delete(key); });
    if (this.sharePending) this.pending.set(key, request);
    return request;
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAt?: string;

  constructor(status: number, code: string, retryAt?: string) {
    super(code);
    this.status = status;
    this.code = code;
    this.retryAt = retryAt;
  }
}
