import type { MouseEvent, ReactNode } from 'react';
import type { Repository, Result, Locale, Factor } from './model.ts';
import type { RequestError } from './client.ts';
import { factorLabels, formatDate, formatNumber, translate } from './i18n.ts';
import { Icon } from './icons.tsx';

export type Navigate = (path: string) => void;
export const repoPath = (repo: Repository) => '/repo/' + encodeURIComponent(repo.owner) + '/' + encodeURIComponent(repo.name);

export function Link({ to, navigate, children, className, ...props }: {
  to: string; navigate: Navigate; children: ReactNode; className?: string; 'aria-current'?: 'page';
}) {
  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    navigate(to);
  }
  return <a href={to} onClick={open} className={className} {...props}>{children}</a>;
}

export function Skeleton({ count = 6 }: { count?: number }) {
  return <div className="skeleton-grid" aria-busy="true">{Array.from({ length: count }, (_, index) =>
    <div className="skeleton-card" key={index}><span /><span /><span /><span /></div>)}</div>;
}

export function Empty({ title, message, children }: { title: string; message: string; children?: ReactNode }) {
  return <div className="empty paper"><img src="/assets/illustrations/emblem.svg" alt="" width="50" height="50" />
    <h3>{title}</h3><p>{message}</p>{children}</div>;
}

export function ErrorState({ error, locale, onRetry }: { error: RequestError; locale: Locale; onRetry: () => void }) {
  const t = translate(locale);
  const messages: Record<string, string> = {
    rateLimit: t('GitHub đang giới hạn yêu cầu. Hãy thử lại sau.', 'GitHub is rate limiting requests. Try again in a moment.'),
    githubUnavailable: t('Không thể lấy dữ liệu từ GitHub lúc này.', 'GitHub data is temporarily unavailable.'),
    notFound: t('Không tìm thấy repository này trên GitHub.', 'This repository could not be found on GitHub.'),
    invalidQuery: t('Từ khóa hoặc bộ lọc chưa hợp lệ. Hãy thử cụm từ khác.', 'This query or filter was invalid. Try a different phrase.'),
  };
  const retryTime = error.retryAt ? new Date(error.retryAt) : null;
  return <div className="error-state paper" role="alert"><Icon name="warning" />
    <div><strong>{messages[error.code] ?? t('Tải dữ liệu chưa thành công.', 'The request did not complete.')}</strong>
      {retryTime && Number.isFinite(retryTime.valueOf()) && <p>{t('Thời điểm thử lại', 'Retry time')} {retryTime.toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}</p>}
    </div>
    <button className="button secondary" onClick={onRetry}>{t('Thử lại', 'Try again')}</button>
  </div>;
}

export function Bookmark({ repo, saved, locale, onToggle }: { repo: Repository; saved: boolean; locale: Locale; onToggle: (repo: Repository) => void }) {
  const t = translate(locale);
  const label = saved ? t('Bỏ lưu', 'Remove bookmark') : t('Lưu repository', 'Bookmark repository');
  return <button type="button" className={'bookmark icon-button' + (saved ? ' saved' : '')}
    title={label} aria-label={label + ' ' + repo.name} aria-pressed={saved} onClick={() => onToggle(repo)}>
    <Icon name="bookmark" /></button>;
}

function Reasons({ repo, locale }: { repo: Result; locale: Locale }) {
  const t = translate(locale);
  const signals = Object.entries(repo.factors) as [Factor, number | null][];
  const strongest = signals.filter((entry): entry is [Factor, number] => entry[1] !== null)
    .sort((a, b) => b[1] - a[1]).slice(0, 2).map(([key, score]) => t(...factorLabels[key]) + ' ' + score + '/100');
  return <details className="reasons">
    <summary><Icon name="sparkles" />{t('Vì sao được đề xuất?', 'Why recommended?')}<Icon name="chevron" /></summary>
    {!repo.explanation &&
      <p>{t('Tín hiệu có điểm cao nhất', 'Highest-scoring signals')} · {strongest.join(' · ')}.
        {' '}{t('Diễn giải AI hiện không khả dụng.', 'An AI explanation is currently unavailable.')}</p>}
    <dl>{signals.map(([key, value]) => <div key={key}><dt>{t(...factorLabels[key])}</dt>
      <dd>{value === null ? t('Chưa có dữ liệu', 'Unavailable') : value + '/100'}</dd></div>)}</dl>
    <small>{t('Điểm do ELREPO tính.', 'Score calculated by ELREPO.')}</small>
  </details>;
}

export function RepoCard({ repo, locale, saved, onToggle, navigate, onTopic }: {
  repo: Repository | Result; locale: Locale; saved: boolean; onToggle: (repo: Repository) => void;
  navigate: Navigate; onTopic: (topic: string) => void;
}) {
  const t = translate(locale);
  const result = 'score' in repo ? repo : null;
  return <article className="repo-card paper">
    <div className="repo-top">
      {repo.avatar ? <img className="avatar" src={repo.avatar} alt="" width="43" height="43" loading="lazy" /> : <span className="avatar icon-avatar"><Icon name="archive" /></span>}
      <div className="repo-name"><Link to={repoPath(repo)} navigate={navigate}>{repo.name}</Link><span>{repo.owner}</span></div>
      <Bookmark repo={repo} saved={saved} locale={locale} onToggle={onToggle} />
    </div>
    <p className="repo-description">{repo.description || t('GitHub chưa có mô tả cho dự án này.', 'GitHub has no description for this project.')}</p>
    <div className="repo-tags">
      {repo.topics.slice(0, 3).map(topic => <button key={topic} onClick={() => onTopic(topic)} title={topic}>{topic}</button>)}
    </div>
    <div className="repo-meta">
      <span title={t('Tổng sao GitHub', 'GitHub lifetime stars')}><Icon name="star" className="star-icon" />{formatNumber(repo.stars, locale, true)}</span>
      <span title="GitHub forks"><Icon name="fork" />{formatNumber(repo.forks, locale, true)}</span>
      {repo.language && <span className="language-stamp"><i />{repo.language}</span>}
      {result && <span className="score" title={t('Điểm đề xuất của ELREPO', 'ELREPO recommendation score')}><Icon name="sparkles" />{result.score}<small>/100</small></span>}
    </div>
    <div className="card-secondary"><span>{formatDate(repo.updatedAt, locale)}</span>{repo.license && <span>{repo.license}</span>}</div>
    {result?.explanation && <p className="card-explanation"><Icon name="sparkles" /><span><b>{t('Ghi chú AI', 'AI note')}</b> · {result.explanation}</span></p>}
    {result && <Reasons repo={result} locale={locale} />}
  </article>;
}
