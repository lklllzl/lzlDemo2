import { FileText } from '@phosphor-icons/react';
import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import {
  candidateProducts,
  extractClauseSources,
  policiesOf,
  sectionPathText,
} from '../../lib/additional-info';
import {
  categoryLabel,
  formatDate,
  formatMoney,
  formatPolicyStatus,
} from '../../lib/format';
import type {
  AdditionalPolicy,
  AdditionalProduct,
  ChatMessage,
  ClauseSource,
} from '../../types';

interface MessageContentProps {
  message: ChatMessage;
  onSourceClick: (source: ClauseSource) => void;
}

function textOf(value: unknown, fallback = ''): string {
  if (value === null || value === undefined) return fallback;
  return String(value);
}

export function MessageContent({ message, onSourceClick }: MessageContentProps) {
  const sources = extractClauseSources(message.additionalInfo);
  const products = candidateProducts(message.additionalInfo);
  const policies = policiesOf(message.additionalInfo);

  return (
    <div className="message-content">
      <div className="markdown">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            a: ({ node: _node, ...props }) => (
              <a {...props} target="_blank" rel="noreferrer noopener" />
            ),
          }}
        >
          {message.content}
        </ReactMarkdown>
      </div>

      {sources.length > 0 ? (
        <div className="source-list">
          <span className="source-list__label">条款出处</span>
          <div className="source-list__grid">
            {sources.map((source, index) => (
              <button
                key={`${source.source_id}-${index}`}
                type="button"
                className="source-chip"
                onClick={() => onSourceClick(source)}
                title={sectionPathText(source)}
              >
                <span className="source-chip__no">{index + 1}</span>
                <FileText size={15} aria-hidden="true" />
                <span className="source-chip__name">{sectionPathText(source)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {products.length > 0 ? (
        <div className="msg-products">
          <span className="msg-panel__label">相关产品</span>
          <div className="msg-products__grid">
            {products.map((product, index) => (
              <MsgProductCard
                key={textOf(product.product_id ?? product.id ?? index, String(index))}
                product={product}
              />
            ))}
          </div>
        </div>
      ) : null}

      {policies.length > 0 ? (
        <div className="msg-policies">
          <span className="msg-panel__label">保单信息</span>
          <div className="msg-policies__grid">
            {policies.map((policy, index) => (
              <MsgPolicyCard
                key={textOf(policy.id ?? policy.policy_number ?? index, String(index))}
                policy={policy}
              />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MsgProductCard({ product }: { product: AdditionalProduct }) {
  const [imageFailed, setImageFailed] = useState(false);
  const name = textOf(product.name ?? product.product_name, '保险产品');
  const reason = product.recommendation_reason ?? product.reason;
  const premium = product.annual_premium_budget ?? product.min_premium;
  return (
    <article className="msg-product">
      <div className="msg-product__media">
        {product.image_url && !imageFailed ? (
          <img
            src={product.image_url}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <span aria-hidden="true">{categoryLabel(product.category).slice(0, 2)}</span>
        )}
      </div>
      <div className="msg-product__body">
        <span className="msg-product__cat">{categoryLabel(product.category)}</span>
        <strong>{name}</strong>
        {product.description ? <p>{textOf(product.description)}</p> : null}
        {reason ? <p className="msg-product__reason">{textOf(reason)}</p> : null}
        {product.highlights && product.highlights.length > 0 ? (
          <div className="msg-product__tags">
            {product.highlights.slice(0, 3).map((item) => (
              <span className="tag tag--small" key={item}>
                {item}
              </span>
            ))}
          </div>
        ) : null}
        {premium ? (
          <small className="msg-product__premium">预算参考 {formatMoney(premium)} / 年</small>
        ) : null}
      </div>
    </article>
  );
}

function MsgPolicyCard({ policy }: { policy: AdditionalPolicy }) {
  const productName = textOf(
    policy.product?.name ?? policy.policy_snapshot?.product_name,
    '保险产品',
  );
  const category = textOf(policy.product?.category ?? policy.policy_snapshot?.category);
  const coverage =
    policy.coverage_amount ??
    policy.coverage_snapshot?.coverage_amount ??
    policy.coverage_snapshot?.annual_limit;
  const coverageValue =
    typeof coverage === 'string' || typeof coverage === 'number' ? coverage : null;
  return (
    <article className="msg-policy">
      <div className="msg-policy__top">
        <div>
          <strong>{productName}</strong>
          {category ? <span>{categoryLabel(category)}</span> : null}
        </div>
        <em className={`policy-pill policy-pill--${textOf(policy.status, 'active')}`}>
          {formatPolicyStatus(policy.status)}
        </em>
      </div>
      <dl>
        {policy.policy_number ? (
          <div>
            <dt>保单号</dt>
            <dd>{textOf(policy.policy_number)}</dd>
          </div>
        ) : null}
        <div>
          <dt>被保人</dt>
          <dd>{textOf(policy.insured_name, '未提供')}</dd>
        </div>
        <div>
          <dt>保障期间</dt>
          <dd>
            {formatDate(policy.effective_at) || '—'} 至 {formatDate(policy.expires_at) || '—'}
          </dd>
        </div>
        {coverageValue !== null ? (
          <div>
            <dt>保额</dt>
            <dd>{formatMoney(coverageValue)}</dd>
          </div>
        ) : null}
        {policy.premium_amount ? (
          <div>
            <dt>保费</dt>
            <dd>{formatMoney(policy.premium_amount)} / 年</dd>
          </div>
        ) : null}
      </dl>
    </article>
  );
}
