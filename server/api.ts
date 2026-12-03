import type { Locale, Period, RankingResponse, SearchResponse } from '../src/model.ts';
import { AI } from './ai.ts';
import { ApiError, Cache } from './cache.ts';
import { extractCommands, extractExcerpts } from './commands.ts';
import { GitHub } from './github.ts';
import { documentationScore, parseIntent, periods, queryTerm, rank, recommendation, unique, weightsFrom } from './search.ts';

const pageSize = 9;
const day = 86_400_000;
const minute = 60_000;
const publicRepo = 'is:public archived:false';

function send(status: number, payload: unknown, retryAt?: string) {
  const headers = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  if (retryAt) headers.set('Retry-After', String(Math.max(0, Math.ceil((Date.parse(retryAt) - Date.now()) / 1000))));
  return Response.json(payload, { status, headers });
}

function filters(params: URLSearchParams) {
  const qualifiers = [publicRepo];
  for (const [param, github] of [['language', 'language'], ['topic', 'topic'], ['technology', 'topic'], ['license', 'license']]) {
    const value = params.get(param)?.trim();
    if (!value) continue;
    if (!/^[a-z0-9.+# -]{1,50}$/i.test(value)) throw new ApiError(400, 'invalidQuery');
    qualifiers.push(github + ':' + queryTerm(value));
  }
  const stars = params.get('stars');
  if (stars && stars !== '0') {
    if (!/^\d{1,7}$/.test(stars)) throw new ApiError(400, 'invalidQuery');
    qualifiers.push('stars:>=' + stars);
  }
  const updated = params.get('updated');
  if (updated) {
    if (!['7', '30', '90', '365'].includes(updated)) throw new ApiError(400, 'invalidQuery');
    qualifiers.push('pushed:>=' + new Date(Date.now() - Number(updated) * day).toISOString().slice(0, 10));
  }
  return qualifiers;
}

export function createApi(env: NodeJS.ProcessEnv, request = fetch, sharePending = true) {
  const github = new GitHub(env, request, sharePending);
  const ai = new AI(env, request, sharePending);
  const cache = new Cache(150, sharePending);
  const weights = weightsFrom(env.RECOMMENDATION_WEIGHTS);

  async function search(params: URLSearchParams): Promise<SearchResponse> {
    const query = (params.get('q') || '').trim().slice(0, 220);
    const locale: Locale = params.get('lang') === 'en' ? 'en' : 'vi';
    const sort = params.get('sort') || 'recommended';
    const pageValue = Number(params.get('page') || 1);
    const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1;
    const qualifiers = filters(params);
    const key = JSON.stringify([query, qualifiers]);
    const collected = await cache.get('search' + key, 5 * minute, async () => {
      const candidateTerms = parseIntent(query);
      const translated = query && (/\s/.test(query)) ? await ai.terms(query) : undefined;
      const terms = translated?.length ? translated : candidateTerms;
      const topicInput = !/\s/.test(query) && /^topic:[a-z0-9][a-z0-9-]{0,49}$/i.test(query) ? query.toLowerCase() : '';
      const searchTerms = topicInput ? [] : terms.length ? terms : query ? [query] : [];
      let keywords = topicInput || searchTerms.slice(0, 3).map(queryTerm).filter(Boolean).join(' ');
      if (!query && qualifiers.length === 1) keywords = 'stars:>=1500';
      if (query && !keywords) throw new ApiError(422, 'invalidQuery');
      const get = (input: string, pageNumber = 1) => github.search([input, ...qualifiers].filter(Boolean).join(' '), pageNumber, 36, query ? undefined : 'stars');
      let response = await get(keywords);
      if (response.items.length < 4 && searchTerms.length > 1) {
        const reduced = searchTerms.slice(0, 2).map(queryTerm).join(' ');
        if (reduced !== keywords) {
          const broader = await get(reduced);
          if (broader.items.length >= response.items.length) {
            response = broader;
            keywords = reduced;
          }
        }
        if (response.items.length < 4) {
          const broadest = queryTerm(searchTerms[0]);
          if (broadest && broadest !== keywords) {
            const broader = await get(broadest);
            if (broader.items.length >= response.items.length) {
              response = broader;
              keywords = broadest;
            }
          }
        }
      }
      let repositories = response.items;
      let partial = response.partial;
      if (response.total > 36) {
        try {
          const next = await get(keywords, 2);
          repositories = unique([...repositories, ...next.items]);
          partial ||= next.partial;
        } catch (error) {
          if (!(error instanceof ApiError) || ![429, 502].includes(error.status)) throw error;
          partial = true;
        }
      }
      const checkedAt = new Date().toISOString();
      const now = Date.parse(checkedAt);
      const narrowTerms = topicInput ? [topicInput.slice(6)] : searchTerms;
      const base = repositories.map(repo => recommendation(repo, narrowTerms, null, weights, now))
        .sort((a, b) => b.score - a.score || a.id - b.id);
      const sample = query ? base.slice(0, 5) : [];
      const enriched = new Map(await Promise.all(sample.map(async repo => {
        const [document, metadata] = await Promise.allSettled([github.readme(repo), github.repository(repo.owner, repo.name)]);
        const docScore = document.status === 'fulfilled' ? documentationScore(document.value?.text ?? null) : null;
        const current = metadata.status === 'fulfilled' ? { ...repo, watchers: metadata.value.watchers } : repo;
        return [repo.id, recommendation(current, narrowTerms, docScore, weights, now)] as const;
      })));
      const results = base.map(repo => enriched.get(repo.id) ?? repo);
      return {
        results, checkedAt, githubTotal: response.total, partial: partial || response.total > repositories.length,
        stats: {
          count: repositories.length, topics: new Set(repositories.flatMap(repo => repo.topics)).size,
          stars: repositories.reduce((sum, repo) => sum + repo.stars, 0),
          recent: repositories.filter(repo => now - Date.parse(repo.createdAt) <= 7 * day).length,
        },
      };
    });
    const ordered = collected.results.slice().sort((a, b) => {
      const primary = sort === 'stars' ? b.stars - a.stars : sort === 'forks' ? b.forks - a.forks :
        sort === 'recent' ? Date.parse(b.updatedAt) - Date.parse(a.updatedAt) : b.score - a.score;
      return primary || b.score - a.score || b.stars - a.stars || a.id - b.id;
    });
    const pages = Math.max(1, Math.ceil(ordered.length / pageSize));
    const safePage = Math.min(page, pages);
    const batch = ordered.slice((safePage - 1) * pageSize, safePage * pageSize);
    const explanations = query && batch.length ? await ai.explain(query, batch, locale) : undefined;
    return {
      items: batch.map(repo => ({ ...repo, explanation: explanations?.get(repo.id) })), total: ordered.length, githubTotal: collected.githubTotal,
      page: safePage, pages, checkedAt: collected.checkedAt, stats: collected.stats, ai: !!explanations?.size, partial: collected.partial,
    };
  }

  async function rankings(period: Period, trending: boolean): Promise<RankingResponse> {
    const collected = await cache.get('rank:' + period, 15 * minute, async () => {
      const now = Date.now();
      const since = new Date(now - periods[period] * day).toISOString();
      const [active, created] = await Promise.allSettled([
        github.search(publicRepo + ' stars:>=10 pushed:>=' + since, 1, 50, 'stars'),
        github.search(publicRepo + ' stars:>=10 created:>=' + since, 1, 50, 'stars'),
      ]);
      if (active.status === 'rejected' && created.status === 'rejected') throw active.reason;
      const batches = [active, created].flatMap(response => response.status === 'fulfilled' ? [response.value] : []);
      const candidates = unique(batches.flatMap(batch => batch.items));
      return {
        candidates, now, since, checkedAt: new Date(now).toISOString(), candidateCount: candidates.length,
        partial: batches.length < 2 || batches.some(batch => batch.partial || batch.total > batch.items.length),
      };
    });
    const { candidates, now, ...metadata } = collected;
    return { ...metadata, items: rank(candidates, period, now, trending).slice(0, 20) };
  }

  return async (req: Request) => {
    try {
      if (req.method !== 'GET') throw new ApiError(405, 'method');
      const url = new URL(req.url);
      if (url.pathname === '/api/health') return send(200, { status: 'ok', aiConfigured: ai.configured });
      if (url.pathname === '/api/search') return send(200, await search(url.searchParams));
      if (url.pathname === '/api/rankings') {
        const period = url.searchParams.get('period') ?? 'week';
        if (period !== 'week' && period !== 'month' && period !== 'year') throw new ApiError(400, 'invalidQuery');
        return send(200, await rankings(period, url.searchParams.get('mode') === 'trending'));
      }
      const match = url.pathname.match(/^\/api\/repos\/([a-zA-Z0-9_.-]{1,100})\/([a-zA-Z0-9_.-]{1,100})(\/analysis)?$/);
      if (match && !['.', '..'].includes(match[1]) && !['.', '..'].includes(match[2])) {
        const repository = await github.repository(match[1], match[2], true);
        const { documents, documentation } = await cache.get('sources:' + repository.id + ':' + (repository.pushedAt ?? ''), 15 * minute,
          () => github.documentation(repository));
        if (match[3]) return send(200, await ai.research(documents));
        return send(200, {
          repository, documentation, aiConfigured: ai.configured, commands: extractCommands(documents),
          excerpts: extractExcerpts(documents),
          documents: documents.map(({ file, url: source }) => ({ file, url: source })),
        });
      }
      throw new ApiError(404, 'notFound');
    } catch (error) {
      if (error instanceof ApiError) {
        return send(error.status, { error: error.code, retryAt: error.retryAt }, error.retryAt);
      }
      return send(500, { error: 'unexpected' });
    }
  };
}
