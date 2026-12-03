import type { SVGProps } from 'react';

const paths = {
  compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4 6-2.5 5.5L8 16l2.5-5.5L16 8Z',
  book: 'M2 5c4.2-2 7.3-1 10 1 2.7-2 5.8-3 10-1v14c-4.2-2-7.3-1-10 1-2.7-2-5.8-3-10-1V5Zm10 1v14',
  archive: 'M3 5h18v4H3zM5 9v10h14V9m-9 4h4',
  search: 'M11 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 13 4 4',
  bookmark: 'M6 4h12v17l-6-4-6 4V4Z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2',
  trend: 'm3 17 6-6 4 4 7-8m-5 0h5v5',
  trophy: 'M8 4h8v6a4 4 0 0 1-8 0V4Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 1h8',
  star: 'm12 3 2.7 5.7 6.3.8-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.5l6.3-.8L12 3Z',
  fork: 'M6 7v8a4 4 0 0 0 4 4h2m6-12v4a4 4 0 0 1-4 4h-2m-8-9a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm12 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm-4 13a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z',
  sparkles: 'M12 2c.1 6 2 8 8 8-6 .1-7.9 2-8 8-.1-6-2-7.9-8-8 6 0 7.9-2 8-8Zm7 13v6m-3-3h6M5 3v5M2.5 5.5h5',
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18',
  tree: 'M12 2 7 9h3l-5 6h4l-5 5h16l-5-5h4l-5-6h3l-5-7Zm0 18v3',
  tag: 'M3 4h8l10 10-7 7L3 10V4Zm4 3h.01',
  external: 'M13 4h7v7m0-7-9 9m7 0v6H5V6h6',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18m-9-9c-4 5-4 13 0 18 4-5 4-13 0-18Z',
  sliders: 'M4 7h16M4 12h16M4 17h16m-11-12v4m6 1v4m-8 1v4',
  chevron: 'm6 9 6 6 6-6',
  left: 'm14 6-6 6 6 6',
  right: 'm10 6 6 6-6 6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'm6 6 12 12M18 6 6 18',
  copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  check: 'm4 12 5 5L20 6',
  warning: 'M12 3 2 20h20L12 3Zm0 6v5m0 3h.01',
  terminal: 'M3 5h18v14H3zM7 9l3 3-3 3m6 0h4',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 8v5m0-8h.01',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Zm10-2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  github: 'M9 19c-4 1-4-2-6-2m12 5v-3.5c.1-1.1-.3-1.8-.8-2.2 3-.4 6.1-1.5 6.1-6.7 0-1.5-.5-2.8-1.5-3.8.2-.4.7-1.8-.2-3.8 0 0-1.2-.4-4 1.5a14 14 0 0 0-7.2 0C4.6 1.6 3.4 2 3.4 2c-.9 2-.4 3.4-.2 3.8C2.3 6.8 2 8.1 2 9.6c0 5.2 3.1 6.3 6.1 6.7-.4.4-.8 1-.8 2.1V22',
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, ...props }: { name: IconName } & SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.65"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name]} /></svg>;
}
