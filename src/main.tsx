import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Locale, Repository } from './model.ts';
import { Explorer } from './explorer.tsx';
import type { View } from './explorer.tsx';
import { Detail } from './detail.tsx';
import { Link } from './components.tsx';
import { useStored } from './client.ts';
import { Icon } from './icons.tsx';
import { translate } from './i18n.ts';
import './style.css';

function repositoryList(value: unknown): value is Repository[] {
  return Array.isArray(value) && value.every(repo => repo && typeof repo.id === 'number' && typeof repo.name === 'string' &&
    typeof repo.owner === 'string' && Array.isArray(repo.topics));
}
function language(value: unknown): value is Locale {
  return value === 'vi' || value === 'en';
}
const getRoute = () => window.location.pathname + window.location.search;
const navItems = [
  ['/', 'Trang chủ', 'Home'],
  ['/explore', 'Kho repository', 'Explorer'],
  ['/rankings', 'Bảng xếp hạng', 'Rankings'],
  ['/trending', 'Đang thịnh hành', 'Trending'],
] as const;

function App() {
  const [route, setRoute] = useState(getRoute);
  const [menu, setMenu] = useState(false);
  const [locale, setLocale] = useStored<Locale>('pine:locale', 'vi', language);
  const [saved, setSaved] = useStored<Repository[]>('pine:saved', [], repositoryList);
  const [recent, setRecent] = useStored<Repository[]>('pine:recent', [], repositoryList);
  const t = translate(locale);
  useEffect(() => {
    const pop = () => { setRoute(getRoute()); setMenu(false); };
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  const navigate = useCallback((to: string) => {
    if (to === getRoute()) return;
    const previous = window.location.pathname;
    const previousPage = new URLSearchParams(window.location.search).get('page');
    window.history.pushState({}, '', to);
    setRoute(getRoute());
    setMenu(false);
    if (window.location.pathname !== previous) window.scrollTo(0, 0);
    else if (new URLSearchParams(window.location.search).get('page') !== previousPage) document.querySelector('.workspace')?.scrollIntoView();
  }, []);

  const onToggle = (repo: Repository) => setSaved(items => items.some(item => item.id === repo.id) ?
    items.filter(item => item.id !== repo.id) : [repo, ...items]);
  const onVisit = useCallback((repo: Repository) => setRecent(items => [repo, ...items.filter(item => item.id !== repo.id)].slice(0, 40)), [setRecent]);
  const url = new URL(route, location.origin);
  const detail = url.pathname.match(/^\/repo\/([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)\/?$/);
  const segment = url.pathname.slice(1).replace(/\/$/, '');
  const view: View = ['explore','rankings','trending','saved','recent'].includes(segment) ? segment as View : 'home';

  return <>
    <a className="skip-link" href="#main">{t('Đến nội dung chính', 'Skip to main content')}</a>
    <header className="site-header">
      <div className="container topbar">
        <Link to="/" navigate={navigate} className="brand"><img src="/assets/illustrations/emblem.svg" width="43" height="43" alt="" />
          <span><strong>ELREPO</strong><small>{t('NHẬT KÝ MÃ NGUỒN MỞ', 'OPEN-SOURCE JOURNAL')}</small></span></Link>
        <button className="mobile-menu icon-button" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="site-nav"
          aria-label={menu ? t('Đóng điều hướng', 'Close navigation') : t('Mở điều hướng', 'Open navigation')}><Icon name={menu ? 'close' : 'menu'} /></button>
        <nav id="site-nav" className={'top-nav' + (menu ? ' open' : '')} aria-label={t('Điều hướng chính', 'Main navigation')}>
          {navItems.map(([to, vi, en]) => <Link key={to} to={to} navigate={navigate}
            aria-current={url.pathname === to ? 'page' : undefined} className={url.pathname === to ? 'active' : ''}>{t(vi,en)}</Link>)}
          <a className="mobile-github" href="https://github.com/" target="_blank" rel="noreferrer">GitHub <Icon name="external" /></a>
        </nav>
        <div className="header-actions">
          <a className="header-github" href="https://github.com/" target="_blank" rel="noreferrer"><Icon name="github" /> GitHub</a>
          <div className="locale" aria-label={t('Ngôn ngữ giao diện', 'Interface language')} role="group">
            <Icon name="globe" />
            <button aria-label="Tiếng Việt" aria-pressed={locale === 'vi'} onClick={() => setLocale('vi')}>VI</button>
            <button aria-label="English" aria-pressed={locale === 'en'} onClick={() => setLocale('en')}>EN</button>
          </div>
        </div>
      </div>
    </header>
    {detail ? <Detail owner={detail[1]} name={detail[2]} locale={locale} navigate={navigate} saved={saved} onToggle={onToggle} onVisit={onVisit} key={url.pathname} /> :
      <Explorer locale={locale} view={view} params={url.searchParams} navigate={navigate} saved={saved} recent={recent} onToggle={onToggle} />}
    <footer className="site-footer">
      <div className="container"><span><Icon name="tree" />ELREPO</span>
        <a href="https://docs.github.com/en/rest" target="_blank" rel="noreferrer">{t('Dữ liệu từ GitHub REST API', 'Data from the GitHub REST API')} <Icon name="external" /></a></div>
    </footer>
  </>;
}

createRoot(document.getElementById('root')!).render(<App />);
