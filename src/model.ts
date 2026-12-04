export type Locale = 'vi' | 'en';
export type Period = 'week' | 'month' | 'year';
export type Factor = 'relevance' | 'activity' | 'maintenance' | 'documentation' | 'stars' | 'forks' | 'community';
export type Scores = Record<Factor, number | null>;

export interface Repository {
  id: number;
  name: string;
  owner: string;
  avatar: string;
  url: string;
  website?: string;
  description: string | null;
  stars: number;
  forks: number;
  watchers: number | null;
  language: string | null;
  topics: string[];
  license: string | null;
  updatedAt: string;
  pushedAt: string | null;
  createdAt: string;
  archived: boolean;
  disabled: boolean;
  defaultBranch: string;
}

export interface Result extends Repository {
  score: number;
  factors: Scores;
  explanation?: string;
}

export interface SearchResponse {
  items: Result[];
  total: number;
  githubTotal: number;
  page: number;
  pages: number;
  checkedAt: string;
  stats: { count: number; topics: number; stars: number; recent: number };
  ai: boolean;
  partial: boolean;
}

export interface RankingResponse {
  items: Repository[];
  since: string;
  checkedAt: string;
  candidateCount: number;
  partial: boolean;
}

export interface DocumentSource {
  file: string;
  url: string;
  text: string;
}

export interface Command {
  text: string;
  source: string;
  kind: 'installation' | 'usage';
  language?: string;
}

export interface DocumentationExcerpt {
  heading?: string;
  text: string;
  source: string;
  kind: 'overview' | 'installation' | 'usage' | 'features' | 'architecture' | 'warnings';
}

export type NoteSection = 'overview' | 'purpose' | 'features' | 'architecture' | 'audience' | 'tradeoffs' |
  'requirements' | 'installation' | 'configuration' | 'usage' | 'verification' | 'warnings';

export interface Note {
  text: string;
  source: string;
  evidence: string;
}

export type Research = Partial<Record<NoteSection, Note[]>>;

export interface RepositoryDetail {
  repository: Repository;
  documents: Array<Omit<DocumentSource, 'text'>>;
  commands: Command[];
  excerpts: DocumentationExcerpt[];
  documentation: 'available' | 'missing' | 'unavailable';
  aiConfigured: boolean;
}

export interface AnalysisResponse {
  available: boolean;
  notes?: Record<Locale, Research>;
}
