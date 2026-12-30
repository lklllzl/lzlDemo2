export type InsuranceCategory = 'medical' | 'critical_illness' | 'life' | 'accident';

/** 后端 Decimal 会以字符串返回，前端统一兼容数字与字符串 */
export type MoneyValue = number | string | null;

export interface Product {
  id: number;
  name: string;
  clause_name: string;
  category: InsuranceCategory | string;
  insurer: string;
  image_url: string | null;
  description: string | null;
  min_premium: MoneyValue;
  max_premium: MoneyValue;
  target_group: string | null;
  highlights: string[] | null;
  status: string;
}

export interface UserSummary {
  id: number;
  username: string;
  email: string;
  display_name: string | null;
  status: string;
  created_at?: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user: UserSummary;
}

export interface StoredAuth {
  token: string;
  user: UserSummary;
}

export interface ChatThread {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  additionalInfo?: AdditionalInfo[];
}

export interface ChatHistory {
  thread_id: string;
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    additional_info?: unknown;
  }>;
  /** 会话停在人工确认上时返回确认内容，刷新后据此恢复确认框 */
  interrupt?: PlanInterruptPayload | null;
}

/** 方案保存前的人工确认内容 */
export interface PlanInterruptPayload {
  plan?: {
    plan_name?: string;
    summary?: string | null;
    annual_premium_budget?: MoneyValue;
    items?: AdditionalProduct[];
  } | null;
  confirm_info?: string;
  action?: string[];
}

export interface ClauseSource {
  source_id: string;
  clause_name?: string | null;
  document_name?: string | null;
  section_path?: string | string[] | null;
  clause_no?: string | null;
  content?: string | null;
  [key: string]: unknown;
}

export interface AdditionalProduct {
  id?: number | string;
  plan_id?: string | null;
  product_id?: number | string;
  name?: string;
  product_name?: string;
  category?: string;
  image_url?: string | null;
  description?: string | null;
  min_premium?: MoneyValue;
  annual_premium_budget?: MoneyValue;
  target_group?: string | null;
  highlights?: string[];
  recommendation_reason?: string | null;
  reason?: string | null;
  status?: string | null;
  [key: string]: unknown;
}

export interface AdditionalPolicy {
  id?: string;
  policy_number?: string | null;
  status?: string | null;
  effective_at?: string | null;
  expires_at?: string | null;
  insured_name?: string | null;
  insured_phone?: string | null;
  coverage_amount?: MoneyValue;
  premium_amount?: MoneyValue;
  product_id?: number | string;
  product?: AdditionalProduct;
  coverage_snapshot?: Record<string, unknown> | null;
  policy_snapshot?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export type AdditionalInfo =
  | { type: 'clause_sources'; sources: ClauseSource[] }
  | { type: 'products'; title: string; products: AdditionalProduct[] }
  | { type: 'policies'; title: string; policies: AdditionalPolicy[] };
