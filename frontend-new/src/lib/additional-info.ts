import type {
  AdditionalInfo,
  AdditionalPolicy,
  AdditionalProduct,
  ChatMessage,
  ClauseSource,
} from '../types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function looksLikePolicy(record: Record<string, unknown>): boolean {
  return Boolean(
    record.policy_number ||
      record.effective_at ||
      record.coverage_snapshot ||
      record.policy_snapshot,
  );
}

function toSources(raw: unknown): ClauseSource[] {
  const entries: Array<[string | undefined, unknown]> = Array.isArray(raw)
    ? raw.map((item) => [undefined, item])
    : isRecord(raw)
      ? Object.entries(raw)
      : [];
  return entries
    .filter((entry): entry is [string | undefined, Record<string, unknown>] =>
      isRecord(entry[1]),
    )
    .map(([sourceId, item]) => ({
      ...item,
      source_id: String(item.source_id ?? sourceId ?? ''),
    }))
    .filter((item) => item.source_id);
}

function toProducts(raw: unknown): AdditionalProduct[] {
  return Array.isArray(raw)
    ? raw.filter((item): item is AdditionalProduct => isRecord(item))
    : [];
}

function toPolicies(raw: unknown): AdditionalPolicy[] {
  return Array.isArray(raw)
    ? raw.filter(
        (item): item is AdditionalPolicy =>
          isRecord(item) && looksLikePolicy(item),
      )
    : [];
}

export function normalizeAdditionalInfo(raw: unknown): AdditionalInfo[] {
  if (!raw) return [];

  if (Array.isArray(raw)) {
    const policies = toPolicies(raw);
    if (policies.length) return [{ type: 'policies', title: '保单信息', policies }];
    const products = toProducts(raw);
    if (products.length) {
      return [
        {
          type: 'products',
          title: products.some((item) => item.product_id) ? '推荐方案产品' : '候选产品',
          products,
        },
      ];
    }
    const sources = toSources(raw);
    return sources.length ? [{ type: 'clause_sources', sources }] : [];
  }

  if (!isRecord(raw)) return [];

  const wrappedSources = raw.clause_sources ?? raw.sources;
  if (wrappedSources) {
    const sources = toSources(wrappedSources);
    return sources.length ? [{ type: 'clause_sources', sources }] : [];
  }

  const wrappedProducts = raw.plan_items ?? raw.candidate_products ?? raw.candidates_products;
  if (wrappedProducts) {
    const products = toProducts(wrappedProducts);
    return products.length
      ? [
          {
            type: 'products',
            title: raw.plan_items ? '推荐方案产品' : '候选产品',
            products,
          },
        ]
      : [];
  }

  const wrappedPolicies = raw.policies ?? raw.policy_items;
  if (wrappedPolicies) {
    const policies = toPolicies(wrappedPolicies);
    return policies.length ? [{ type: 'policies', title: '保单信息', policies }] : [];
  }

  if (looksLikePolicy(raw)) {
    return [{ type: 'policies', title: '保单信息', policies: [raw as AdditionalPolicy] }];
  }

  const sources = toSources(raw);
  return sources.length ? [{ type: 'clause_sources', sources }] : [];
}

export function attachAdditionalInfo<T extends Pick<ChatMessage, 'role' | 'additionalInfo'>>(
  messages: T[],
  info: AdditionalInfo[],
): T[] {
  if (info.length === 0) return messages;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index].role === 'assistant') {
      const next = [...messages];
      next[index] = {
        ...messages[index],
        additionalInfo: [...(messages[index].additionalInfo ?? []), ...info],
      };
      return next;
    }
  }
  return messages;
}

export function extractClauseSources(info: AdditionalInfo[] | undefined): ClauseSource[] {
  return (info ?? [])
    .filter(
      (item): item is Extract<AdditionalInfo, { type: 'clause_sources' }> =>
        item.type === 'clause_sources',
    )
    .flatMap((item) => item.sources);
}

export function sectionPathText(source: ClauseSource): string {
  if (Array.isArray(source.section_path)) return source.section_path.join(' / ');
  return source.section_path || source.clause_name || source.document_name || '保险条款';
}

export function candidateProducts(info: AdditionalInfo[] | undefined) {
  return (info ?? [])
    .filter(
      (item): item is Extract<AdditionalInfo, { type: 'products' }> =>
        item.type === 'products',
    )
    .flatMap((item) => item.products);
}

export function policiesOf(info: AdditionalInfo[] | undefined) {
  return (info ?? [])
    .filter(
      (item): item is Extract<AdditionalInfo, { type: 'policies' }> =>
        item.type === 'policies',
    )
    .flatMap((item) => item.policies);
}
