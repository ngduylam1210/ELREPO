import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Locale, Period, RankingResponse, Repository, SearchResponse } from './model.ts';
import { useRequest } from './client.ts';
import { Empty, ErrorState, Link, RepoCard, repoPath, Skeleton } from './components.tsx';
import type { Navigate } from './components.tsx';
import { formatDate, formatNumber, periodLabels, translate } from './i18n.ts';
import { Icon } from './icons.tsx';
import type { IconName } from './icons.tsx';

const suggested = [
  { label: ['Chatbot AI', 'AI chatbots'], query: 'AI chatbot', icon: 'sparkles' },
  { label: ['Tự động hóa', 'Automation'], query: 'topic:automation', icon: 'code' },
  { label: ['ESP32 & IoT', 'ESP32 & IoT'], query: 'ESP32 IoT', icon: 'compass' },
  { label: ['Học máy', 'Machine learning'], query: 'topic:machine-learning', icon: 'star' },
  { label: ['Phát triển web', 'Web development'], query: 'topic:web-development', icon: 'globe' },
] as const;

export type View = 'home' | 'explore' | 'rankings' | 'trending' | 'saved' | 'recent';
const labels: Record<View, [string, string]> = {
  home: ['Trang chủ', 'Home'], explore: ['Kho repository', 'Repository explorer'], rankings: ['Bảng xếp hạng', 'Rankings'],
  trending: ['Đang thịnh hành', 'Trending'], saved: ['Đã lưu', 'Saved discoveries'], recent: ['Đã xem gần đây', 'Recently explored'],
};

export const exploreLink = (key?: string, value?: string) => '/explore' + (key && value ? '?' + new URLSearchParams({ [key]: value }) : '');

function Hero({ locale, query, onSearch }: { locale: Locale; query: string; onSearch: (query: string) => void }) {
  const t = translate(locale);
  const [input, setInput] = useState(query);
  useEffect(() => setInput(query), [query]);
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(input.trim());
  }
  return <section className="hero paper">
    <div className="hero-art" aria-hidden="true" />
    <div className="hero-content">
      <div className="eyebrow"><Icon name="compass" />{t('NHẬT KÝ KHÁM PHÁ MÃ NGUỒN MỞ', 'THE OPEN-SOURCE EXPLORATION JOURNAL')}</div>
      <h1>{t('Khám phá điều', 'Discover the')}{' '}<br /><em>{t('chưa biết.', 'unknown.')}</em></h1>
      <p>{t('Tìm những dự án mã nguồn mở đáng chú ý trên GitHub. Mô tả ý tưởng của bạn và khám phá với AI.', 'Find extraordinary open-source projects on GitHub. Describe what you want to build and explore with AI.')}</p>
      <form className="search-form" onSubmit={search} role="search">
        <Icon name="search" />
        <input value={input} onChange={event => setInput(event.target.value)} maxLength={220}
          aria-label={t('Mô tả hoặc nhập từ khóa repository', 'Describe or enter repository keywords')}
          placeholder={t('Ví dụ: chatbot AI với Python…', 'Try: an AI chatbot built with Python…')} />
        <button className="button primary" type="submit">{t('Tìm kiếm', 'Search')}<Icon name="sparkles" /></button>
      </form>
      <div className="suggestions"><span>{t('Thử tìm', 'Try a search')}</span>
        {suggested.map(({ label, query: value }) => <button key={value} onClick={() => onSearch(value)}>{t(label[0], label[1])}</button>)}
      </div>
    </div>
    <div className="art-label" aria-hidden="true"><Icon name="tree" /><span>{t('Bìa rừng thông', 'The pine frontier')}</span></div>
  </section>;
}

function Statistics({ data, locale, loading }: { data?: SearchResponse; locale: Locale; loading: boolean }) {
  const t = translate(locale);
  const figures: { icon: IconName; label: string; value?: number }[] = [
    { icon: 'archive', label: t('Repository đã tìm thấy', 'Repositories found'), value: data?.stats.count },
    { icon: 'tag', label: t('Chủ đề trong kết quả', 'Topics in results'), value: data?.stats.topics },
    { icon: 'star', label: t('Tổng sao trong kết quả', 'Total stars in results'), value: data?.stats.stars },
    { icon: 'clock', label: t('Dự án tạo trong 7 ngày', 'Projects created in 7 days'), value: data?.stats.recent },
  ];
  return <div className="statistics paper" aria-busy={loading} aria-label={t('Thống kê trong nhóm repository đã tải', 'Statistics for the loaded repositories')}>
    {figures.map(({ icon, label, value }) => <div className="stat" key={icon}>
      <div className="stat-icon"><Icon name={icon} /></div>
      <div><strong>{value === undefined ? '—' : formatNumber(value, locale, value >= 10_000)}</strong><span>{label}</span></div>
    </div>)}
  </div>;
}

function Sidebar({ view, locale, navigate, saved, recent, topic, language }: {
  view: View; locale: Locale; navigate: Navigate; saved: number; recent: number; topic: string; language: string;
}) {
  const t = translate(locale);
  const entries: [View, IconName, string, number?][] = [
    ['explore', 'archive', '/explore'], ['saved', 'bookmark', '/saved', saved], ['recent', 'clock', '/recent', recent],
    ['trending', 'trend', '/trending'],
  ];
  const categories: [string, string, string, IconName][] = [
    ['topic', 'artificial-intelligence', t('Công cụ AI', 'AI tools'), 'sparkles'],
    ['topic', 'developer-tools', t('Công cụ lập trình', 'Developer tools'), 'code'],
    ['topic', 'web-development', t('Phát triển web', 'Web development'), 'globe'],
    ['topic', 'iot', 'IoT & ESP32', 'compass'],
  ];
  return <aside className="sidebar paper">
    <div className="side-title"><Icon name="book" /><h2>{t('Mục lục', 'Archive index')}</h2></div>
    <nav aria-label={t('Mục lục repository', 'Repository index')} className="side-nav">
      {entries.map(([entry, icon, path, count]) => {
        const active = (view === entry || (entry === 'explore' && view === 'home')) && !topic && !language;
        return <Link to={path} navigate={navigate} className={active ? 'selected' : ''} key={entry} aria-current={active ? 'page' : undefined}>
          <Icon name={icon} />{entry === 'explore' ? t('Tất cả repository', 'All repositories') : t(...labels[entry])}
          {count !== undefined && <span className="side-count">{count}</span>}
        </Link>;
      })}
    </nav>
    <div className="side-group">
      <h3>{t('CHỦ ĐỀ', 'TOPICS')}</h3>
      {categories.map(([key, value, label, icon]) => <Link key={value} to={exploreLink(key, value)} navigate={navigate} className={topic === value ? 'selected' : ''}>
        <Icon name={icon} />{label}
      </Link>)}
    </div>
    <div className="side-group side-languages">
      <h3>{t('NGÔN NGỮ', 'LANGUAGES')}</h3>
      {['Python', 'JavaScript', 'TypeScript', 'Rust', 'Go'].map(value => <Link key={value} to={exploreLink('language', value)} navigate={navigate} className={language === value ? 'selected' : ''}>
        <i className={'lang-dot lang-' + value.toLowerCase()} />{value}
      </Link>)}
    </div>
  </aside>;
}

type FilterKey = 'language' | 'license' | 'topic' | 'technology' | 'stars' | 'updated' | 'sort';
const filterKeys: FilterKey[] = ['language','license','topic','technology','stars','updated','sort'];

function Filters({ params, locale, onChange }: { params: URLSearchParams; locale: Locale; onChange: (key: FilterKey | null, value: string) => void }) {
  const t = translate(locale);
  const [expanded, setExpanded] = useState(false);
  const any = filterKeys.some(key => params.has(key));
  function select(key: FilterKey, text: string, items: [string, string][]) {
    const value = params.get(key) ?? '';
    const options = value && !items.some(([option]) => option === value) ? [...items, [value, value]] : items;
    return <label className="filter"><span>{text}</span><div><select value={value} onChange={event => onChange(key, event.target.value)}>
      {options.map(([option, label]) => <option key={option} value={option}>{label}</option>)}</select><Icon name="chevron" /></div></label>;
  }
  return <div className="filter-panel paper">
    <div className="filters">
      {select('language', t('Ngôn ngữ', 'Language'), [['', t('Tất cả', 'Any')], ...['Python','JavaScript','TypeScript','Go','Rust','C','C++','Java','Ruby','PHP','C#','Kotlin','Swift','Shell'].map((value): [string,string] => [value,value])])}
      {select('topic', t('Chủ đề', 'Topic'), [['', t('Tất cả', 'Any')], ...['artificial-intelligence','automation','machine-learning','iot','web-development','developer-tools'].map((value): [string,string] => [value,value])])}
      {select('license', t('Giấy phép', 'License'), [['', t('Tất cả', 'Any')], ['mit','MIT'],['apache-2.0','Apache 2.0'],['gpl-3.0','GPL 3.0'],['bsd-3-clause','BSD 3-Clause'],['mpl-2.0','MPL 2.0']])}
      {select('sort', t('Sắp xếp', 'Sort by'), [['', t('Điểm đề xuất', 'Recommended')],['stars',t('Nhiều sao nhất','Most stars')],['forks',t('Nhiều fork nhất','Most forks')],['recent',t('Mới cập nhật','Recently updated')]])}
      <button type="button" className="button secondary more-filters" aria-expanded={expanded} aria-controls="extra-filters" onClick={() => setExpanded(!expanded)}>
        <Icon name="sliders" />{t('Bộ lọc', 'Filters')}</button>
    </div>
    {expanded && <div className="filters extra-filters" id="extra-filters">
      {select('technology', t('Công nghệ', 'Technology'), [['',t('Tất cả','Any')],...['docker','kubernetes','react','nodejs','nextjs','pytorch','tensorflow','arduino','esp32'].map((value): [string,string] => [value,value])])}
      {select('stars', t('Số sao tối thiểu', 'Minimum stars'), [['',t('Bất kỳ','Any')],['10','10'],['100','100'],['1000','1,000'],['10000','10,000']])}
      {select('updated', t('Hoạt động gần đây', 'Recent activity'), [['',t('Bất kỳ','Any')],...['7','30','90','365'].map((value): [string,string] => [value, value + t(' ngày',' days')])])}
      {any && <button className="button secondary" onClick={() => onChange(null, '')}>{t('Xóa bộ lọc','Clear filters')}</button>}
    </div>}
  </div>;
}

function RankSection({ locale, navigate, period, onPeriod, compact = false, trending = false }: {
  locale: Locale; navigate: Navigate; period: Period; onPeriod: (period: Period) => void; compact?: boolean; trending?: boolean;
}) {
  const t = translate(locale);
  const [retry, setRetry] = useState(0);
  const { data, error, loading } = useRequest<RankingResponse>('/api/rankings?period=' + period + (trending ? '&mode=trending' : ''), retry);
  return <section className="ranking paper" aria-busy={loading}>
    <header className="section-heading">
      <div className="section-title"><span className="section-icon"><Icon name={trending ? 'trend' : 'trophy'} /></span>
        <div><h2>{trending ? t(...labels.trending) : t(...labels.rankings)}</h2>
          <p>{t('Các dự án công khai có hoạt động hoặc được tạo trong kỳ.', 'Public projects with new activity or a creation date in the selected period.')}</p></div></div>
      <div className="periods" role="group" aria-label={t('Khoảng thời gian', 'Ranking period')}>
        {(Object.keys(periodLabels) as Period[]).map(key => <button className={period === key ? 'selected' : ''} aria-pressed={period === key}
          onClick={() => onPeriod(key)} key={key}>{t(...periodLabels[key])}</button>)}
      </div>
    </header>
    {data && <p className="method">
      <Icon name="info" />{t('Từ', 'From')} {formatDate(data.since, locale)} {t('đến', 'to')} {formatDate(data.checkedAt, locale)}
      {' · '}{formatNumber(data.candidateCount, locale)} {t('ứng viên từ GitHub', 'GitHub candidates')}
      {' · '}{trending ? t('Ưu tiên hoạt động mới; dùng thêm sao và fork tích lũy.', 'Prioritizes recent activity, with lifetime stars and forks as supporting signals.') :
        t('Điểm dựa trên sao và fork tích lũy, cùng độ gần của hoạt động.', 'Ranking combines lifetime stars and forks with activity recency.')}
    </p>}
    {loading && <Skeleton count={3} />}
    {error && <ErrorState locale={locale} error={error} onRetry={() => setRetry(retry + 1)} />}
    {data?.items.length === 0 && <Empty title={t('Chưa có khám phá trong kỳ', 'No discoveries in this period')} message={t('Hãy chọn khoảng thời gian khác.', 'Try a different period.')} />}
    {Boolean(data?.items.length) && <ol className="rank-list">
      {data!.items.slice(0, compact ? 5 : 20).map((repo, index) => <li key={repo.id}>
        <span className="rank-no">{String(index + 1).padStart(2, '0')}</span>
        <img src={repo.avatar} alt="" width="38" height="38" loading="lazy" />
        <div className="rank-name"><Link to={repoPath(repo)} navigate={navigate}>{repo.owner}/{repo.name}</Link>
          <p>{repo.description || t('Chưa có mô tả.', 'No description yet.')}</p></div>
        <span className="rank-language">{repo.language || '—'}</span>
        <span className="rank-stat rank-stars" title={t('Tổng sao GitHub', 'GitHub lifetime stars')}><Icon name="star" className="star-icon" />{formatNumber(repo.stars, locale, true)}</span>
        <span className="rank-stat rank-forks" title="GitHub forks"><Icon name="fork" />{formatNumber(repo.forks, locale, true)}</span>
        <span className="rank-date">{formatDate(repo.pushedAt ?? repo.createdAt, locale)}</span>
      </li>)}
    </ol>}
  </section>;
}

export function Explorer({ locale, view, params, navigate, saved, recent, onToggle }: {
  locale: Locale; view: View; params: URLSearchParams; navigate: Navigate;
  saved: Repository[]; recent: Repository[]; onToggle: (repo: Repository) => void;
}) {
  const t = translate(locale);
  const [retry, setRetry] = useState(0);
  const [period, setPeriod] = useState<Period>('week');
  const query = params.get('q') ?? '';
  const listing = view === 'home' || view === 'explore';
  const browse = listing && !query && !filterKeys.some(key => params.has(key));
  const apiParams = new URLSearchParams(params);
  apiParams.set('lang', locale);
  const { data, error, loading } = useRequest<SearchResponse>(listing ? '/api/search?' + apiParams : null, retry);
  const local = view === 'saved' ? saved : recent;
  const savedIDs = new Set(saved.map(repo => repo.id));
  const applySearch = (value: string) => navigate(value ? exploreLink('q', value) : '/explore');
  const onTopic = (value: string) => navigate(exploreLink('topic', value));
  function update(key: FilterKey | 'page' | null, value: string) {
    const next = new URLSearchParams(params);
    if (key !== 'page') next.delete('page');
    if (!key) filterKeys.forEach(filter => next.delete(filter));
    else if (!value || (key === 'page' && value === '1')) next.delete(key);
    else next.set(key, value);
    navigate('/explore' + (next.size ? '?' + next : ''));
  }
  const heading = listing ? (query ? t('Kết quả tìm kiếm', 'Search results') : t(...labels.explore)) : t(...labels[view]);
  const showFeatured = browse && (data?.page ?? 1) === 1;
  const renderCards = (repos: Repository[]) => <div className="repository-grid">{repos.map(repo =>
    <RepoCard key={repo.id} repo={repo} saved={savedIDs.has(repo.id)} locale={locale} onToggle={onToggle} navigate={navigate} onTopic={onTopic} />
  )}</div>;

  return <main id="main" className="container page">
    {listing && <><Hero locale={locale} query={query} onSearch={applySearch} /><Statistics data={data} locale={locale} loading={loading} /></>}
    <div className="workspace">
      <Sidebar view={view} locale={locale} navigate={navigate} saved={saved.length} recent={recent.length}
        topic={params.get('topic') ?? ''} language={params.get('language') ?? ''} />
      <div className="workspace-main">
        <div className="workspace-tabs paper" aria-label={t('Các khu vực khám phá', 'Discovery sections')}>
          {([['explore','archive'],['rankings','trophy'],['trending','trend']] as const).map(([item, icon]) =>
            <Link key={item} to={'/' + item} navigate={navigate} className={view === item || view === 'home' && item === 'explore' ? 'selected' : ''}>
              <Icon name={icon} />{t(...labels[item])}</Link>)}
          <a className="workspace-github" href="https://github.com/explore" target="_blank" rel="noreferrer">
            <Icon name="github" />{t('Khám phá GitHub', 'Discover GitHub')}<Icon name="external" /></a>
        </div>
        {(view === 'rankings' || view === 'trending') ? <RankSection locale={locale} navigate={navigate} period={period} onPeriod={setPeriod} trending={view === 'trending'} /> :
          <section aria-busy={loading} className="explorer-results">
            {listing && <Filters params={params} locale={locale} onChange={update} />}
            <header className="section-heading listing-heading">
              <div className="section-title"><span className="section-icon"><Icon name={showFeatured ? 'star' : view === 'saved' ? 'bookmark' : view === 'recent' ? 'clock' : 'archive'} /></span>
                <div><h2>{showFeatured ? t('Khám phá nổi bật', 'Featured discoveries') : heading}</h2>
                  <p>{query ? '“' + query + '”' : showFeatured ? t('Các dự án được đề xuất từ dữ liệu GitHub.', 'Recommended projects from GitHub data.') :
                    view === 'saved' ? t('Danh sách được lưu trên trình duyệt này.', 'Bookmarks saved in this browser.') :
                    view === 'recent' ? t('Các hồ sơ bạn đã mở trên trình duyệt này.', 'Records you opened in this browser.') : undefined}</p>
                </div></div>
              {data && <span className="result-count">{formatNumber(data.total, locale)} {t('repository', 'repositories')}</span>}
            </header>
            {loading && <Skeleton />}
            {error && <ErrorState locale={locale} error={error} onRetry={() => setRetry(retry + 1)} />}
            {data && data.items.length === 0 && <Empty title={t('Không tìm thấy repository', 'No repositories found')}
              message={t('Thử từ khóa ngắn hơn hoặc bỏ bớt bộ lọc.', 'Try a shorter query or fewer filters.')} />}
            {data && data.items.length > 0 && <>
              {renderCards(showFeatured ? data.items.slice(0, 3) : data.items)}
              {showFeatured && data.items.length > 3 && <>
                <h2 className="more-heading">{t('Các hồ sơ khác', 'More records')}</h2>
                {renderCards(data.items.slice(3))}
              </>}
              {data.partial && <p className="list-scope"><Icon name="info" />{t('Sắp xếp trong', 'Ranked within')} {formatNumber(data.total, locale)} {t('repository đã tải từ GitHub.', 'repositories loaded from GitHub.')}</p>}
              {data.pages > 1 && <nav className="pagination" aria-label={t('Phân trang', 'Pagination')}>
                <button className="button secondary" disabled={data.page <= 1} onClick={() => update('page', String(data.page - 1))}>
                  <Icon name="left" />{t('Trước', 'Previous')}</button>
                <span>{t('Trang', 'Page')} {data.page} / {data.pages}</span>
                <button className="button secondary" disabled={data.page >= data.pages} onClick={() => update('page', String(data.page + 1))}>
                  {t('Tiếp', 'Next')}<Icon name="right" /></button>
              </nav>}
            </>}
            {!listing && (local.length ? renderCards(local) : <Empty title={view === 'saved' ? t('Chưa lưu repository nào', 'No bookmarks yet') : t('Chưa xem repository nào', 'No recent repositories')}
              message={t('Mở kho repository để bắt đầu khám phá.', 'Visit the repository explorer to get started.')}>
              <Link to="/explore" navigate={navigate} className="button primary">{t('Mở kho repository', 'Open repository explorer')}</Link>
            </Empty>)}
          </section>}
      </div>
    </div>
    {view === 'home' && <RankSection locale={locale} navigate={navigate} period={period} onPeriod={setPeriod} compact />}
  </main>;
}
