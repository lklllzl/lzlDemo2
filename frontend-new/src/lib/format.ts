import type { InsuranceCategory, MoneyValue } from '../types';

export interface CategoryMeta {
  key: InsuranceCategory;
  label: string;
  shortLabel: string;
  blurb: string;
}

export const CATEGORY_ORDER: InsuranceCategory[] = [
  'medical',
  'critical_illness',
  'life',
  'accident',
];

export const CATEGORY_META: Record<InsuranceCategory, CategoryMeta> = {
  medical: {
    key: 'medical',
    label: '医疗险',
    shortLabel: '医疗',
    blurb: '住院与特殊门诊的大额开销，交给报销',
  },
  critical_illness: {
    key: 'critical_illness',
    label: '重疾险',
    shortLabel: '重疾',
    blurb: '确诊约定疾病后的一次性给付，弥补收入中断',
  },
  life: {
    key: 'life',
    label: '寿险',
    shortLabel: '寿险',
    blurb: '把家庭责任，写进一份长期的约定',
  },
  accident: {
    key: 'accident',
    label: '意外险',
    shortLabel: '意外',
    blurb: '突发意外的医疗与伤残保障，杠杆高',
  },
};

export function isInsuranceCategory(value: unknown): value is InsuranceCategory {
  return typeof value === 'string' && value in CATEGORY_META;
}

export function categoryLabel(value: unknown): string {
  return isInsuranceCategory(value) ? CATEGORY_META[value].label : '保险产品';
}

export function toNumber(value: MoneyValue | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

export function formatNumber(value: MoneyValue | undefined): string {
  const number = toNumber(value);
  if (number === null) return '—';
  return number.toLocaleString('zh-CN', {
    maximumFractionDigits: Number.isInteger(number) ? 0 : 2,
    minimumFractionDigits: Number.isInteger(number) ? 0 : 2,
  });
}

export function formatMoney(value: MoneyValue | undefined): string {
  const number = toNumber(value);
  if (number === null) return '—';
  return `¥${formatNumber(number)}`;
}

export function initialsOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? '安';
}

export function formatThreadTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();
  if (isYesterday) return '昨天';
  if (date.getFullYear() === now.getFullYear()) {
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
  }
  return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`;
}

export function formatDate(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  return value.slice(0, 10);
}

export function formatPolicyStatus(value: unknown): string {
  switch (String(value ?? '')) {
    case 'active':
      return '生效中';
    case 'pending':
      return '待生效';
    case 'expired':
      return '已失效';
    case 'terminated':
      return '已终止';
    default:
      return String(value ?? '未知');
  }
}
