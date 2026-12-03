import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Bookmark, ErrorState, Link, Skeleton } from './components.tsx';
import type { Navigate } from './components.tsx';
import { useRequest } from './client.ts';
import { formatDate, formatNumber, noteLabels, translate } from './i18n.ts';
import { Icon } from './icons.tsx';
import type { IconName } from './icons.tsx';
import type { AnalysisResponse, Command, Locale, NoteSection, Repository, RepositoryDetail } from './model.ts';

function Panel({ id, title, icon, children }: { id: string; title: string; icon: IconName; children: ReactNode }) {
  return <section className="detail-panel paper" id={id}><header className="section-title">
    <span className="section-icon"><Icon name={icon} /></span><h2>{title}</h2></header>{children}</section>;
}

function CommandBlock({ command, locale }: { command: Command; locale: Locale }) {
  const t = translate(locale);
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
      setState('failed');
    }
  }
  return <div className="command-block">
    <div><a href={command.source} target="_blank" rel="noreferrer"><Icon name="external" />{t('Nguồn dòng lệnh', 'Command source')}</a>
      <button type="button" onClick={copy}><Icon name={state === 'copied' ? 'check' : 'copy'} />
        {state === 'copied' ? t('Đã chép', 'Copied') : state === 'failed' ? t('Không thể sao chép', 'Copy failed') : t('Sao chép', 'Copy')}</button>
      <span className="sr-only" role="status">{state === 'copied' ? t('Đã chép lệnh', 'Command copied') : state === 'failed' ? t('Không thể sao chép lệnh', 'Could not copy command') : ''}</span>
    </div>
    <pre><code>{command.text}</code></pre>
  </div>;
}

const sections: [string, IconName, [string,string]][] = [
  ['overview', 'archive', ['Tổng quan dự án', 'Project overview']],
  ['research', 'sparkles', ['Ghi chú nghiên cứu AI', 'AI research notes']],
  ['features', 'star', ['Tính năng chính', 'Key features']],
  ['architecture', 'compass', ['Kiến trúc kỹ thuật', 'Technical architecture']],
  ['installation', 'terminal', ['Hướng dẫn cài đặt', 'Installation guide']],
  ['usage', 'book', ['Hướng dẫn sử dụng', 'Usage instructions']],
  ['warnings', 'warning', ['Lưu ý và cảnh báo', 'Warnings and notes']],
];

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
  const notes = analysis.data?.notes?.[noteLocale];
  const tn = translate(noteLocale);
  const sourcePlaceholder = t('Chưa có phân tích dựa trên tài liệu cho mục này.', 'A documentation-backed analysis is unavailable for this section.');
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
  function notesOrEmpty(keys: NoteSection[]) {
    const generated = renderNotes(keys);
    return generated.length ? generated : <p>{sourcePlaceholder}</p>;
  }
  function guideExcerpts(kind: 'installation' | 'usage') {
    const excerpts = data?.excerpts.filter(item => item.kind === kind) ?? [];
    if (!excerpts.length) return null;
    return <div className="guide-excerpts">
      <p className="verified-label"><Icon name="check" />{t('Đoạn hướng dẫn từ tài liệu', 'Guide excerpts from source documentation')}</p>
      {excerpts.map(({ heading, text, source }, index) => <div className="evidence" key={index}>
        <h3>{heading}</h3><blockquote>{text}</blockquote>
        <a href={source} target="_blank" rel="noreferrer">{t('Mở tài liệu', 'Open documentation')} <Icon name="external" /></a>
      </div>)}
    </div>;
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
            {sections.map(([id, icon, label]) => <a href={'#' + id} key={id}><Icon name={icon} />{t(...label)}</a>)}
          </nav>
        </aside>
        <div className="detail-main">
          <Panel id="overview" icon="archive" title={t(...sections[0][2])}>
            <p className="verified-label"><Icon name="check" />{t('Dữ liệu từ GitHub', 'Data from GitHub')}</p>
            <p>{repo.description || t('Dự án chưa có mô tả trên GitHub.', 'The project has no description on GitHub.')}</p>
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
          </Panel>
          <Panel id="research" icon="sparkles" title={t(...sections[1][2])}>
            <div className="analysis-controls">
              <p className="source-label"><Icon name="sparkles" />{t('Nhận định của AI dựa trên tài liệu', 'AI interpretations based on documentation')}</p>
              <div className="periods" role="group" aria-label={t('Ngôn ngữ ghi chú', 'Research language')}>
                <button aria-pressed={noteLocale === 'vi'} className={noteLocale === 'vi' ? 'selected' : ''} onClick={() => setNoteLocale('vi')}>Tiếng Việt</button>
                <button aria-pressed={noteLocale === 'en'} className={noteLocale === 'en' ? 'selected' : ''} onClick={() => setNoteLocale('en')}>English</button>
              </div>
            </div>
            {data.aiConfigured && data.documents.length > 0 && !analysis.data?.available &&
              <button className="button primary" onClick={() => setAnalysisRun(analysisRun + 1)} disabled={analysis.loading}><Icon name="sparkles" />
                {analysis.loading ? t('Đang phân tích…', 'Analyzing…') : analysisRun ? t('Thử tạo lại', 'Retry generating') : t('Tạo tóm tắt song ngữ', 'Generate bilingual summary')}</button>}
            {!data.aiConfigured && <p>{t('Dịch vụ AI chưa được cấu hình. Bạn có thể đọc tài liệu gốc và các lệnh đã trích dẫn bên dưới.', 'The AI service is not configured. Original documentation and extracted commands are available below.')}</p>}
            {data.aiConfigured && !data.documents.length && <p>{t('Chưa có tài liệu đã tải để tạo phân tích có nguồn.', 'No documentation has been loaded for a source-backed analysis.')}</p>}
            {data.aiConfigured && data.documents.length > 0 && !analysisRun && <p>{t('Tạo ghi chú tiếng Việt và tiếng Anh từ các tài liệu đã tải.', 'Generate Vietnamese and English notes from the loaded documentation.')}</p>}
            {analysis.loading && <Skeleton count={1} />}
            {(analysis.error || analysis.data && !analysis.data.available) && <p role="status">{t('Chưa thể tạo bản phân tích song ngữ có nguồn.', 'A source-backed bilingual analysis could not be generated.')}</p>}
            {renderNotes(['overview','purpose','audience','tradeoffs'])}
          </Panel>
          <Panel id="features" icon="star" title={t(...sections[2][2])}>{notesOrEmpty(['features'])}</Panel>
          <Panel id="architecture" icon="compass" title={t(...sections[3][2])}>{notesOrEmpty(['architecture'])}</Panel>
          <Panel id="installation" icon="terminal" title={t(...sections[4][2])}>
            {renderNotes(['requirements','installation','configuration','verification'])}
            {guideExcerpts('installation')}
            <p className="verified-label"><Icon name="check" />{t('Trích dẫn trực tiếp từ tài liệu', 'Verbatim excerpts from documentation')}</p>
            {data.commands.some(command => command.kind === 'installation') ?
              data.commands.filter(command => command.kind === 'installation').map(command => <CommandBlock command={command} locale={locale} key={command.text} />) :
              <p>{t('Chưa trích được khối lệnh cài đặt từ các tài liệu đã tải.', 'No installation command block was extracted from the loaded documentation.')}</p>}
            {data.documents.length > 0 && <><h3>{t('Tài liệu nguồn', 'Source documentation')}</h3>
              <ul className="source-list">{data.documents.map(doc => <li key={doc.url}><a href={doc.url} target="_blank" rel="noreferrer"><Icon name="external" />{doc.file}</a></li>)}</ul></>}
          </Panel>
          <Panel id="usage" icon="book" title={t(...sections[5][2])}>
            {renderNotes(['usage'])}
            {guideExcerpts('usage')}
            {data.commands.some(command => command.kind === 'usage') ?
              <><p className="verified-label"><Icon name="check" />{t('Trích dẫn trực tiếp từ tài liệu', 'Verbatim excerpts from documentation')}</p>
                {data.commands.filter(command => command.kind === 'usage').map(command => <CommandBlock command={command} locale={locale} key={command.text} />)}</> :
              !notes?.usage?.length && !data.excerpts.some(item => item.kind === 'usage') && <p>{t('Chưa có ví dụ sử dụng được trích từ tài liệu đã tải.', 'No usage example was extracted from the loaded documentation.')}</p>}
          </Panel>
          <Panel id="warnings" icon="warning" title={t(...sections[6][2])}>
            {repo.archived && <p className="warning-text">{t('GitHub đánh dấu dự án này đã lưu trữ.', 'GitHub marks this project as archived.')}</p>}
            {data.documentation !== 'available' && <p className="warning-text">{data.documentation === 'missing' ?
              t('Không tìm thấy README hoặc tài liệu phù hợp trong các vị trí đã kiểm tra.', 'No README or relevant documentation was found in the locations checked.') :
              t('Một số tài liệu không thể tải từ GitHub lúc này.', 'Documentation could not be retrieved from GitHub at this time.')}</p>}
            {notes?.warnings?.length ? renderNotes(['warnings']) : <p>{t('Chưa có nhận định dựa trên tài liệu về rủi ro hoặc khả năng tương thích.', 'Documentation-backed findings about risks or compatibility are unavailable.')}</p>}
          </Panel>
        </div>
      </div>
    </>}
  </main>;
}
