import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Bookmark, ErrorState, Link, Skeleton } from './components.tsx';
import type { Navigate } from './components.tsx';
import { useRequest } from './client.ts';
import { formatDate, formatNumber, noteLabels, translate } from './i18n.ts';
import { Icon } from './icons.tsx';
import type { IconName } from './icons.tsx';
import type { AnalysisResponse, Command, DocumentationExcerpt, Locale, NoteSection, Repository, RepositoryDetail } from './model.ts';

function Panel({ id, title, icon, children }: { id: string; title: string; icon: IconName; children: ReactNode }) {
  return <section className="detail-panel paper" id={id} tabIndex={-1} aria-labelledby={id + '-title'}><header className="section-title">
    <span className="section-icon"><Icon name={icon} /></span><h2 id={id + '-title'}>{title}</h2></header>{children}</section>;
}

function CommandBlock({ command, locale }: { command: Command; locale: Locale }) {
  const t = translate(locale);
  const code = useRef<HTMLElement>(null);
  const [state, setState] = useState<'ready' | 'copied' | 'failed'>('ready');
  useEffect(() => {
    if (state === 'ready') return;
    const timer = setTimeout(() => setState('ready'), 2200);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(command.text);
      setState('copied');
    } catch {
      const selection = window.getSelection();
      if (selection && code.current) {
        const range = document.createRange();
        range.selectNodeContents(code.current);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      setState('failed');
    }
  }
  return <div className="command-block">
    <div><a href={command.source} target="_blank" rel="noreferrer"><Icon name="external" />
        {command.language ? t('Nguồn ví dụ', 'Example source') : t('Nguồn dòng lệnh', 'Command source')}</a>
      <button type="button" onClick={copy}><Icon name={state === 'copied' ? 'check' : 'copy'} />
        {state === 'copied' ? t('Đã chép', 'Copied') : state === 'failed' ? t('Hãy sao chép thủ công', 'Copy manually') : t('Sao chép', 'Copy')}</button>
      <span className="sr-only" role="status">{state === 'copied' ? t('Đã sao chép', 'Copied') :
        state === 'failed' ? t('Đã chọn nội dung để sao chép thủ công.', 'Text selected for manual copying.') : ''}</span>
    </div>
    <pre><code ref={code}>{command.text}</code></pre>
  </div>;
}

const sections = {
  overview: ['archive', 'Tổng quan dự án', 'Project overview'],
  usage: ['book', 'Hướng dẫn sử dụng', 'Usage instructions'],
  installation: ['terminal', 'Hướng dẫn cài đặt', 'Installation guide'],
  features: ['star', 'Tính năng chính', 'Key features'],
  architecture: ['compass', 'Kiến trúc kỹ thuật', 'Technical architecture'],
  documentation: ['external', 'Tài liệu nguồn', 'Source documentation'],
  research: ['sparkles', 'Ghi chú nghiên cứu AI', 'AI research notes'],
  warnings: ['warning', 'Lưu ý và cảnh báo', 'Warnings and notes'],
} as const;
type SectionId = keyof typeof sections;

function SourceLink({ url, children }: { url: string; children: ReactNode }) {
  return <a href={url} target="_blank" rel="noreferrer"><Icon name="external" />{children}</a>;
}

export function Detail({ owner, name, locale, saved, navigate, onToggle, onVisit }: {
  owner: string; name: string; locale: Locale; saved: Repository[]; navigate: Navigate;
  onToggle: (repo: Repository) => void; onVisit: (repo: Repository) => void;
}) {
  const t = translate(locale);
  const [retry, setRetry] = useState(0);
  const [analysisRun, setAnalysisRun] = useState(0);
  const [noteLocale, setNoteLocale] = useState(locale);
  useEffect(() => setNoteLocale(locale), [locale]);
  const route = '/api/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(name);
  const { data, error, loading } = useRequest<RepositoryDetail>(route, retry);
  const analysis = useRequest<AnalysisResponse>(analysisRun ? route + '/analysis' : null, analysisRun);
  const repo = data?.repository;
  useEffect(() => { if (repo) onVisit(repo); }, [repo, onVisit]);
  useEffect(() => {
    if (data && window.location.hash) {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    }
  }, [data]);
  const notes = analysis.data?.notes?.[noteLocale];
  const tn = translate(noteLocale);
  const overview = data?.excerpts.find(item => item.kind === 'overview');
  const hasExcerpts = (kind: DocumentationExcerpt['kind']) => data?.excerpts.some(item => item.kind === kind);
  const visible: Record<SectionId, boolean> = {
    overview: true,
    usage: true,
    installation: true,
    features: Boolean(hasExcerpts('features') || notes?.features?.length),
    architecture: Boolean(hasExcerpts('architecture') || notes?.architecture?.length),
    documentation: Boolean(data?.documents.length || repo?.website),
    research: Boolean(data?.aiConfigured && data.documents.length),
    warnings: Boolean(repo?.archived || repo?.disabled || data?.documentation !== 'available' || hasExcerpts('warnings') || notes?.warnings?.length),
  };

  function title(id: SectionId) {
    const [, vi, en] = sections[id];
    return t(vi, en);
  }
  function panel(id: SectionId, children: ReactNode) {
    return visible[id] && <Panel id={id} icon={sections[id][0]} title={title(id)}>{children}</Panel>;
  }
  function renderNotes(keys: NoteSection[]) {
    return keys.flatMap(key => {
      const entries = notes?.[key];
      return entries?.length ? [<div className="notes" key={key} lang={noteLocale}><h3>{tn(...noteLabels[key])}</h3><ul>
        {entries.map(({ text, source, evidence }, index) => <li key={index}>{text}{' '}
          <a href={source} target="_blank" rel="noreferrer">{tn('Nguồn', 'Source')} <Icon name="external" /></a>
          <details className="evidence"><summary>{tn('Trích đoạn đối chiếu', 'Supporting excerpt')}</summary><blockquote>{evidence}</blockquote></details></li>)}
      </ul></div>] : [];
    });
  }
  function renderExcerpts(kind: DocumentationExcerpt['kind']) {
    const excerpts = data?.excerpts.filter(item => item.kind === kind) ?? [];
    if (!excerpts.length) return null;
    return <div className="guide-excerpts">
      {excerpts.map(({ heading, text, source }) => <div className="guide-excerpt" key={source + text}>
        {heading && kind !== 'overview' && <h3>{heading}</h3>}
        <blockquote>{text}</blockquote>
        <SourceLink url={source}>{t('Đọc tài liệu gốc', 'Read source documentation')}</SourceLink>
      </div>)}
    </div>;
  }
  function guide(kind: 'installation' | 'usage', keys: NoteSection[]) {
    const commands = data?.commands.filter(command => command.kind === kind) ?? [];
    const source = data?.documents[0];
    return <>
      {renderExcerpts(kind)}
      {commands.map(command => <CommandBlock command={command} locale={locale} key={command.text} />)}
      {renderNotes(keys)}
      {!commands.length && !hasExcerpts(kind) && !keys.some(key => notes?.[key]?.length) &&
        <div className="guide-fallback">
          <p>{kind === 'usage' ? t('Chưa tìm thấy hướng dẫn sử dụng trong tài liệu đã tải.', 'No usage instructions were found in the loaded documentation.') :
            t('Chưa tìm thấy hướng dẫn cài đặt trong tài liệu đã tải.', 'No installation instructions were found in the loaded documentation.')}</p>
          {kind === 'usage' && (hasExcerpts('installation') || data?.commands.some(command => command.kind === 'installation')) &&
            <a href="#installation"><Icon name="terminal" />{title('installation')}</a>}
          {source && <SourceLink url={source.url}>{t('Mở tài liệu', 'Open documentation')} · {source.file}</SourceLink>}
          {repo?.website && <SourceLink url={repo.website}>{t('Trang web dự án', 'Project website')}</SourceLink>}
          {!source && repo && <SourceLink url={repo.url}>{t('Xem dự án trên GitHub', 'View project on GitHub')}</SourceLink>}
        </div>}
    </>;
  }
  return <main id="main" className="container page detail-page">
    <div className="breadcrumbs"><Link to="/explore" navigate={navigate}><Icon name="left" />{t('Kho repository', 'Repository explorer')}</Link>
      <span>/</span><span>{owner}/{name}</span></div>
    {loading && <Skeleton count={3} />}
    {error && <ErrorState error={error} locale={locale} onRetry={() => setRetry(retry + 1)} />}
    {repo && data && <>
      <section className="repo-header paper">
        <div className="repo-header-main">
          {repo.avatar && <img src={repo.avatar} alt="" className="detail-avatar" width="76" height="76" />}
          <div><div className="eyebrow"><Icon name="archive" />{t('HỒ SƠ REPOSITORY', 'REPOSITORY RECORD')}</div>
            <h1>{repo.name}</h1><p>{repo.owner}</p></div>
        </div>
        <div className="repo-actions">
          <Bookmark repo={repo} saved={saved.some(item => item.id === repo.id)} locale={locale} onToggle={onToggle} />
          <a className="button primary" href={repo.url} target="_blank" rel="noreferrer"><Icon name="github" />{t('Mở trên GitHub', 'Open on GitHub')}<Icon name="external" /></a>
        </div>
      </section>
      <div className="detail-layout">
        <aside className="detail-index sidebar paper">
          <div className="side-title"><Icon name="book" /><h2>{t('Mục lục hồ sơ', 'Record index')}</h2></div>
          <nav className="side-nav" aria-label={t('Các mục trong hồ sơ', 'Record sections')}>
            {(Object.keys(sections) as SectionId[]).filter(id => visible[id]).map(id =>
              <a href={'#' + id} key={id}><Icon name={sections[id][0]} />{title(id)}</a>)}
          </nav>
        </aside>
        <div className="detail-main">
          {panel('overview', <>
            {repo.description && <p className="project-description">{repo.description}</p>}
            {overview && overview.text !== repo.description && renderExcerpts('overview')}
            {!repo.description && !overview && <p>{t('Dự án chưa có mô tả công khai.', 'The project has no public description.')}</p>}
            <div className="detail-jumps">
              <a className="button primary" href="#usage"><Icon name="book" />{title('usage')}</a>
              <a className="button secondary" href="#installation"><Icon name="terminal" />{title('installation')}</a>
            </div>
            <div className="detail-metrics">
              <div><Icon name="star" /><strong>{formatNumber(repo.stars, locale)}</strong><span>{t('Sao', 'Stars')}</span></div>
              <div><Icon name="fork" /><strong>{formatNumber(repo.forks, locale)}</strong><span>Fork</span></div>
              <div><Icon name="eye" /><strong>{repo.watchers === null ? '—' : formatNumber(repo.watchers, locale)}</strong><span>{t('Người theo dõi', 'Watchers')}</span></div>
            </div>
            <dl className="detail-facts">
              <div><dt>{t('Ngôn ngữ', 'Language')}</dt><dd>{repo.language || '—'}</dd></div>
              <div><dt>{t('Giấy phép', 'License')}</dt><dd>{repo.license || t('Chưa xác định', 'Unspecified')}</dd></div>
              <div><dt>{t('Cập nhật cuối', 'Last updated')}</dt><dd>{formatDate(repo.updatedAt, locale)}</dd></div>
              <div><dt>{t('Đẩy mã gần nhất', 'Last push')}</dt><dd>{formatDate(repo.pushedAt, locale)}</dd></div>
              <div><dt>{t('Trạng thái trên GitHub', 'GitHub status')}</dt><dd>{repo.archived ? t('Đã lưu trữ', 'Archived') : repo.disabled ?
                t('Đã vô hiệu hóa', 'Disabled') : t('Công khai, chưa lưu trữ', 'Public, not archived')}</dd></div>
            </dl>
            {repo.topics.length > 0 && <div className="repo-tags">{repo.topics.map(topic =>
              <Link to={'/explore?' + new URLSearchParams({ topic })} key={topic} navigate={navigate}>{topic}</Link>)}</div>}
          </>)}
          {panel('usage', guide('usage', ['usage']))}
          {panel('installation', guide('installation', ['requirements', 'installation', 'configuration', 'verification']))}
          {panel('features', <>{renderExcerpts('features')}{renderNotes(['features'])}</>)}
          {panel('architecture', <>{renderExcerpts('architecture')}{renderNotes(['architecture'])}</>)}
          {panel('documentation', <ul className="source-list">
            {repo.website && <li><SourceLink url={repo.website}>{t('Trang web dự án', 'Project website')}</SourceLink></li>}
            {data.documents.map(doc => <li key={doc.url}><SourceLink url={doc.url}>{doc.file}</SourceLink></li>)}
          </ul>)}
          {panel('research', <>
            <div className="analysis-controls">
              <p className="source-label"><Icon name="sparkles" />{t('Nhận định của AI dựa trên tài liệu', 'AI interpretations based on documentation')}</p>
              <div className="periods" role="group" aria-label={t('Ngôn ngữ ghi chú', 'Research language')}>
                <button aria-pressed={noteLocale === 'vi'} className={noteLocale === 'vi' ? 'selected' : ''} onClick={() => setNoteLocale('vi')}>Tiếng Việt</button>
                <button aria-pressed={noteLocale === 'en'} className={noteLocale === 'en' ? 'selected' : ''} onClick={() => setNoteLocale('en')}>English</button>
              </div>
            </div>
            {!analysis.data?.available &&
              <button className="button primary" onClick={() => setAnalysisRun(run => run + 1)} disabled={analysis.loading}><Icon name="sparkles" />
                {analysis.loading ? t('Đang phân tích…', 'Analyzing…') : analysisRun ? t('Thử tạo lại', 'Retry generating') : t('Tạo tóm tắt song ngữ', 'Generate bilingual summary')}</button>}
            {analysis.loading && <Skeleton count={1} />}
            {(analysis.error || analysis.data && !analysis.data.available) && <p role="status">{t('Chưa thể tạo bản phân tích song ngữ có nguồn.', 'A source-backed bilingual analysis could not be generated.')}</p>}
            {renderNotes(['overview','purpose','audience','tradeoffs'])}
          </>)}
          {panel('warnings', <>
            {repo.archived && <p className="warning-text">{t('GitHub đánh dấu dự án này đã lưu trữ.', 'GitHub marks this project as archived.')}</p>}
            {repo.disabled && <p className="warning-text">{t('GitHub đã vô hiệu hóa dự án này.', 'GitHub has disabled this project.')}</p>}
            {data.documentation !== 'available' && <p className="warning-text">{data.documentation === 'missing' ?
              t('Không tìm thấy README hoặc tài liệu phù hợp trong các vị trí đã kiểm tra.', 'No README or relevant documentation was found in the locations checked.') :
              t('Một số tài liệu không thể tải từ GitHub lúc này.', 'Documentation could not be retrieved from GitHub at this time.')}</p>}
            {renderExcerpts('warnings')}
            {renderNotes(['warnings'])}
          </>)}
        </div>
      </div>
    </>}
  </main>;
}
