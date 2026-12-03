import type { Factor, Locale, NoteSection, Period } from './model.ts';

export type Translate = (vi: string, en: string) => string;
export const translate = (locale: Locale): Translate => (vi, en) => locale === 'vi' ? vi : en;

export const periodLabels: Record<Period, [string, string]> = {
  week: ['Tuần này', 'This week'], month: ['Tháng này', 'This month'], year: ['Năm này', 'This year'],
};

export const factorLabels: Record<Factor, [string, string]> = {
  relevance: ['Độ liên quan', 'Relevance'], activity: ['Hoạt động gần đây', 'Recent activity'],
  maintenance: ['Tín hiệu bảo trì', 'Maintenance signals'], documentation: ['Tài liệu', 'Documentation'],
  stars: ['Sao', 'Stars'], forks: ['Fork', 'Forks'], community: ['Người theo dõi', 'Watchers'],
};

export const noteLabels: Record<NoteSection, [string, string]> = {
  overview: ['Tổng quan dự án', 'Project overview'], purpose: ['Mục đích', 'Purpose'], features: ['Tính năng chính', 'Key features'],
  architecture: ['Kiến trúc và nguyên lý', 'Architecture and principles'], audience: ['Đối tượng sử dụng', 'Target users'],
  tradeoffs: ['Ưu điểm và giới hạn', 'Strengths and limitations'], requirements: ['Yêu cầu môi trường', 'Environment and requirements'],
  installation: ['Các bước cài đặt', 'Installation steps'], configuration: ['Cấu hình và biến môi trường', 'Configuration and environment'],
  usage: ['Cách sử dụng', 'Usage'], verification: ['Kiểm tra sau cài đặt', 'Verification'],
  warnings: ['Lưu ý và cảnh báo', 'Warnings and notes'],
};

export function formatNumber(value: number, locale: Locale, compact = false) {
  return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { notation: compact ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(value);
}

export function formatDate(value: string | null | undefined, locale: Locale) {
  if (!value || !Number.isFinite(Date.parse(value))) return '—';
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
}
