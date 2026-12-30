const STORAGE_PREFIX = 'anxinbao.apply.v1.';

export type HealthKey = 'hospitalized' | 'chronic' | 'underwriting';

export interface ApplyDraft {
  relation: string;
  age: string;
  budget: string;
  hasMedicalInsurance: boolean;
  health: Record<HealthKey, boolean | null>;
}

export const EMPTY_DRAFT: ApplyDraft = {
  relation: '本人',
  age: '',
  budget: '',
  hasMedicalInsurance: true,
  health: {
    hospitalized: null,
    chronic: null,
    underwriting: null,
  },
};

function storageKey(productId: number): string {
  return `${STORAGE_PREFIX}${productId}`;
}

export function readDraft(productId: number): ApplyDraft | null {
  try {
    const raw = window.localStorage.getItem(storageKey(productId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ApplyDraft>;
    return {
      ...EMPTY_DRAFT,
      ...parsed,
      health: { ...EMPTY_DRAFT.health, ...(parsed.health ?? {}) },
    };
  } catch {
    return null;
  }
}

export function writeDraft(productId: number, draft: ApplyDraft): void {
  try {
    window.localStorage.setItem(storageKey(productId), JSON.stringify(draft));
  } catch {
    // 本地存储不可用时仍允许完成本次填写
  }
}

export function clearDraft(productId: number): void {
  window.localStorage.removeItem(storageKey(productId));
}
