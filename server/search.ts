import type { Factor, Period, Repository, Result, Scores } from '../src/model.ts';

const day = 86_400_000;
export const periods: Record<Period, number> = { week: 7, month: 30, year: 365 };
export const defaultWeights: Record<Factor, number> = {
  relevance: 40, activity: 20, maintenance: 15, documentation: 10, stars: 8, forks: 4, community: 3,
};
const factors = Object.keys(defaultWeights) as Factor[];

export function weightsFrom(value?: string) {
  try {
    const parsed = JSON.parse(value || '{}');
    const result = { ...defaultWeights };
    for (const key of factors) {
      if (typeof parsed[key] === 'number' && Number.isFinite(parsed[key]) && parsed[key] >= 0) result[key] = parsed[key];
    }
    return Object.values(result).some(weight => weight > 0) ? result : defaultWeights;
  } catch {
    return defaultWeights;
  }
}

export function normalize(text: string) {
  return text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');
}

const intents = [
  [/\b(tro ly|hoi dap|chatbot|chat bot)\b/, 'chatbot'],
  [/\b(hoc may|machine learning)\b/, 'machine learning'],
  [/\b(hoc sau|deep learning)\b/, 'deep learning'],
  [/\b(thi giac may tinh|computer vision)\b/, 'computer vision'],
  [/\b(ban hang|thuong mai dien tu|e commerce|e-commerce|ecommerce)\b/, 'ecommerce'],
  [/\b(tu dong hoa|automation)\b/, 'automation'],
  [/\b(tac nhan ai|ai agents?)\b/, 'ai agents'],
  [/\b(giam sat|monitoring)\b/, 'monitoring'],
  [/\b(nha thong minh|smart home)\b/, 'smart home'],
] as const;
const stop = new Set('a an the to of on in and or for with build building create make find repositories repository repos repo projects project open source open-source using want would please i me my need that helps tutorial tutorials beginner beginners coding web website trang lam tim dung xay xay-dung cho bang voi ve nhung mot cac giup du an ma nguon mo co ban viet khi phat trien nguoi moi bat dau'.split(' '));

export function parseIntent(text: string): string[] {
  let query = normalize(text).replace(/[^a-z0-9+#. -]/g, ' ');
  const matched: string[] = [];
  for (const [pattern, meaning] of intents) {
    if (pattern.test(query)) {
      matched.push(meaning);
      query = query.replace(pattern, ' ');
    }
  }
  const words = query.split(/\s+/).filter(word => word.length > 1 && !stop.has(word) && /[a-z0-9]/.test(word));
  return [...new Set([...words, ...matched])].slice(0, 6);
}

export function queryTerm(text: string) {
  const clean = text.replace(/[^a-z0-9.+# -]/gi, '').trim().slice(0, 60);
  return clean.includes(' ') ? '"' + clean + '"' : clean;
}

function age(date: string | null, now: number) {
  const time = date ? Date.parse(date) : NaN;
  return Number.isFinite(time) ? Math.max(0, (now - time) / day) : Infinity;
}

function logScale(value: number, reference: number) {
  return Math.min(100, 100 * Math.log1p(value) / Math.log1p(reference));
}

export function recommendation(repo: Repository, terms: string[], documentation: number | null, weights = defaultWeights, now = Date.now()): Result {
  const name = normalize(repo.name).replace(/[-_]/g, ' ');
  const tags = normalize(repo.topics.join(' ') + ' ' + (repo.language ?? '')).replace(/[-_]/g, ' ');
  const description = normalize(repo.description ?? '');
  const lastPush = age(repo.pushedAt, now);
  const signals: Scores = {
    relevance: terms.length ? 100 * terms.reduce((sum, term) => {
      const needle = normalize(term).replace(/[-_]/g, ' ');
      return sum + (name.includes(needle) || tags.includes(needle) ? 1 : description.includes(needle) ? 0.8 : 0);
    }, 0) / terms.length : null,
    activity: 100 * Math.exp(-lastPush / 150),
    maintenance: repo.archived || repo.disabled ? 0 : 30 + 70 * Math.exp(-lastPush / 540),
    documentation,
    stars: logScale(repo.stars, 60_000),
    forks: logScale(repo.forks, 12_000),
    community: repo.watchers === null ? null : logScale(repo.watchers, 1_000),
  };
  const known = factors.filter(key => signals[key] !== null);
  const totalWeight = known.reduce((sum, key) => sum + weights[key], 0);
  const weighted = known.reduce((sum, key) => sum + signals[key]! * weights[key], 0);
  const score = totalWeight ? Math.round(weighted / totalWeight) : 0;
  for (const key of known) signals[key] = Math.round(signals[key]!);
  return { ...repo, score: repo.archived || repo.disabled ? Math.min(35, score) : score, factors: signals };
}

export function documentationScore(text: string | null) {
  if (!text) return 0;
  const headings = [...text.matchAll(/^#{1,5} +(.+)$/gm)].map(match => normalize(match[1])).join(' ');
  return Math.min(100, 28 + Math.min(24, text.length / 150) +
    (/install|setup|getting started|cai dat/.test(headings) ? 18 : 0) +
    (/usage|example|quickstart|su dung/.test(headings) ? 18 : 0) +
    (/config|requirement|contribut|security/.test(headings) ? 12 : 0));
}

export function unique(repositories: Repository[]) {
  return [...new Map(repositories.map(repo => [repo.id, repo])).values()];
}

export function rank(repositories: Repository[], period: Period, now: number, trending = false) {
  const limit = periods[period];
  const score = (repo: Repository) => {
    const event = Math.min(age(repo.createdAt, now), age(repo.pushedAt, now));
    const starWeight = trending ? 0.30 : 0.65;
    const activityWeight = trending ? 0.60 : 0.25;
    return starWeight * logScale(repo.stars, 100_000) + activityWeight * Math.max(0, 100 * (1 - event / limit)) +
      0.10 * logScale(repo.forks, 15_000);
  };
  return repositories.filter(repo => !repo.archived && Math.min(age(repo.createdAt, now), age(repo.pushedAt, now)) <= limit)
    .sort((a, b) => score(b) - score(a) || b.stars - a.stars || a.id - b.id);
}
