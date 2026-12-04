import { ApiError, Cache } from './cache.ts';
import type { DocumentSource, Repository } from '../src/model.ts';

interface GitHubRepo {
  id: number; name: string; owner: { login: string; avatar_url: string }; html_url: string;
  description: string | null; homepage?: string | null; stargazers_count: number; forks_count: number; subscribers_count?: number;
  language: string | null; topics?: string[]; license?: { spdx_id: string | null } | null;
  updated_at: string; pushed_at: string | null; created_at: string; archived: boolean; disabled: boolean;
  default_branch: string; private: boolean; visibility?: string;
}
interface SearchPage { items: GitHubRepo[]; total_count: number; incomplete_results: boolean }
interface GitHubFile { type: string; path: string; encoding: string; content: string; sha: string; html_url: string }

function adapt(item: GitHubRepo): Repository {
  const homepage = URL.parse(item.homepage ?? '');
  return {
    id: item.id, name: item.name, owner: item.owner.login, avatar: item.owner.avatar_url, url: item.html_url,
    website: homepage && ['http:', 'https:'].includes(homepage.protocol) ? homepage.href : undefined,
    description: item.description, stars: item.stargazers_count, forks: item.forks_count,
    watchers: item.subscribers_count ?? null, language: item.language, topics: item.topics ?? [],
    license: item.license?.spdx_id === 'NOASSERTION' ? null : item.license?.spdx_id ?? null,
    updatedAt: item.updated_at, pushedAt: item.pushed_at, createdAt: item.created_at, archived: item.archived,
    disabled: item.disabled, defaultBranch: item.default_branch,
  };
}

export class GitHub {
  private cache: Cache;
  private env: NodeJS.ProcessEnv;
  private request: typeof fetch;

  constructor(env: NodeJS.ProcessEnv, request = fetch, sharePending = true) {
    this.env = env;
    this.request = request;
    this.cache = new Cache(500, sharePending);
  }

  private async get<T>(path: string, ttl: number): Promise<T> {
    return this.cache.get(path, ttl, async () => {
      const headers: Record<string, string> = {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': this.env.GITHUB_API_VERSION || '2022-11-28',
        'User-Agent': 'ELREPO',
      };
      if (this.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + this.env.GITHUB_TOKEN;
      let response: Response;
      try {
        response = await this.request('https://api.github.com' + path, { headers, signal: AbortSignal.timeout(9000) });
      } catch {
        throw new ApiError(502, 'githubUnavailable');
      }
      if (response.status === 429 || response.status === 403) {
        const retry = response.headers.get('retry-after');
        const reset = response.headers.get('x-ratelimit-reset');
        if (retry || response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0' || (await response.text()).toLowerCase().includes('rate limit')) {
          const time = retry && /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 :
            retry ? Date.parse(retry) : reset && /^\d+$/.test(reset) ? Number(reset) * 1000 : NaN;
          throw new ApiError(429, 'rateLimit', Number.isFinite(time) ? new Date(time).toISOString() : undefined);
        }
        throw new ApiError(502, 'githubUnavailable');
      }
      if (response.status === 404) throw new ApiError(404, 'notFound');
      if (response.status === 422) throw new ApiError(422, 'invalidQuery');
      if (!response.ok) throw new ApiError(502, 'githubUnavailable');
      return await response.json() as T;
    });
  }

  async search(query: string, page = 1, size = 36, sort?: 'stars' | 'updated') {
    const params = new URLSearchParams({ q: query, page: String(page), per_page: String(size) });
    if (sort) params.set('sort', sort);
    const response = await this.get<SearchPage>('/search/repositories?' + params, 5 * 60_000);
    return { items: response.items.filter(repo => !repo.private && !repo.disabled).map(adapt), total: response.total_count, partial: response.incomplete_results };
  }

  async repository(owner: string, name: string, searchFallback = false) {
    try {
      const repo = await this.get<GitHubRepo>('/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name), 10 * 60_000);
      if (repo.private || (repo.visibility && repo.visibility !== 'public')) throw new ApiError(404, 'notFound');
      return adapt(repo);
    } catch (error) {
      if (!searchFallback || !(error instanceof ApiError) || error.status !== 429) throw error;
      const { items } = await this.search('repo:' + owner + '/' + name + ' is:public fork:true', 1, 5);
      const match = items.find(repo => repo.owner.toLowerCase() === owner.toLowerCase() && repo.name.toLowerCase() === name.toLowerCase());
      if (!match) throw error;
      return match;
    }
  }

  private async readFile(path: string): Promise<DocumentSource | null> {
    try {
      const file = await this.get<GitHubFile>(path, 15 * 60_000);
      if (file.encoding !== 'base64' || !file.content || !file.html_url) return null;
      const encoded = file.content.replace(/\s/g, '').slice(0, 37_336);
      const text = new TextDecoder().decode(Uint8Array.from(atob(encoded), char => char.charCodeAt(0)).subarray(0, 28_000));
      return text.trim() ? { file: file.path, url: file.html_url, text } : null;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  }

  async readme(repo: Repository) {
    return this.readFile('/repos/' + encodeURIComponent(repo.owner) + '/' + encodeURIComponent(repo.name) + '/readme');
  }

  private async publicReadme(repo: Repository): Promise<DocumentSource | null> {
    const path = [repo.owner, repo.name, ...repo.defaultBranch.split('/')].map(encodeURIComponent).join('/');
    return this.cache.get('public-readme:' + path, 15 * 60_000, async () => {
      for (const file of ['README.md', 'Readme.md', 'readme.md', 'README.rst', 'README']) {
        const response = await this.request('https://raw.githubusercontent.com/' + path + '/' + file, {
          signal: AbortSignal.timeout(5000), redirect: 'error',
        });
        if (!response.ok || !response.body) continue;
        const reader = response.body.getReader();
        const data = new Uint8Array(28_000);
        let length = 0;
        try {
          while (length < data.length) {
            const chunk = await reader.read();
            if (chunk.done) break;
            const sample = chunk.value.subarray(0, data.length - length);
            data.set(sample, length);
            length += sample.length;
          }
        } finally {
          await reader.cancel();
        }
        const text = new TextDecoder().decode(data.subarray(0, length));
        if (text.trim()) {
          const url = 'https://github.com/' + encodeURIComponent(repo.owner) + '/' + encodeURIComponent(repo.name) +
            '/blob/' + repo.defaultBranch.split('/').map(encodeURIComponent).join('/') + '/' + file;
          return { file, url, text };
        }
      }
      return null;
    });
  }

  async documentation(repo: Repository) {
    const base = '/repos/' + encodeURIComponent(repo.owner) + '/' + encodeURIComponent(repo.name) + '/contents';
    const branches = await Promise.allSettled([
      this.readme(repo),
      this.get<GitHubFile[]>(base, 15 * 60_000),
      this.get<GitHubFile[]>(base + '/docs', 15 * 60_000),
    ]);
    const main = branches[0];
    const paths = branches.slice(1).flatMap(result =>
      result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : []);
    const guide = paths.find(file => file.type === 'dir' && /^docs\/(?:guides?|getting[-_ ]started|en|source|user)$/i.test(file.path));
    if (guide) {
      try { paths.push(...await this.get<GitHubFile[]>(base + '/' + guide.path, 15 * 60_000)); } catch { /* Các nguồn còn lại vẫn dùng được. */ }
    }
    const guideFile = /(?:^|\/)(?:install(?:ation)?|usage|getting[-_ ]?started|quick[-_ ]?start|setup|tutorials?|examples?)(?:\.(?:md|mdx|rst|txt))?$/i;
    const referenceFile = /(?:^|\/)(?:features|architecture|overview|requirements|configuration|security)(?:\.(?:md|mdx|rst|txt))?$/i;
    const indexFile = /^docs\/(?:[^/]+\/)?(?:index|readme)\.(?:md|mdx|rst|txt)$/i;
    const projectFile = /(?:^|\/)(?:package\.json|pyproject\.toml|requirements\.txt|dockerfile|compose\.ya?ml|\.env\.example)$/i;
    const priority = (path: string) => projectFile.test(path) ? 1 : guideFile.test(path) ? 3 :
      indexFile.test(path) || referenceFile.test(path) ? 2 : 0;
    const readmePath = main.status === 'fulfilled' ? main.value?.file : undefined;
    const selected = paths.filter(file => file.type === 'file' && file.path !== readmePath && priority(file.path) > 0)
      .sort((a, b) => priority(b.path) - priority(a.path));
    const related = await Promise.allSettled(selected.slice(0, 4).map(file => this.readFile(base + '/' + file.path.split('/').map(encodeURIComponent).join('/'))));
    const documents = related.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
    if (main.status === 'fulfilled' && main.value) documents.unshift(main.value);
    if (main.status === 'rejected' && main.reason instanceof ApiError && [429, 502].includes(main.reason.status)) {
      const readme = await this.publicReadme(repo).catch(() => null);
      if (readme) documents.unshift(readme);
    }
    const failed = [...branches, ...related].some(result => result.status === 'rejected' &&
      !(result.reason instanceof ApiError && result.reason.status === 404));
    return { documents, documentation: documents.length ? 'available' as const : failed ? 'unavailable' as const : 'missing' as const };
  }
}
