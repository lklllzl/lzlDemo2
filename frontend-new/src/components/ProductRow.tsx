import { ArrowUpRight } from '@phosphor-icons/react';

import { categoryLabel, formatNumber, toNumber } from '../lib/format';
import type { Product } from '../types';

interface ProductRowProps {
  product: Product;
  index: number;
  onOpen: (product: Product) => void;
}

export function ProductRow({ product, index, onOpen }: ProductRowProps) {
  const min = toNumber(product.min_premium);
  const max = toNumber(product.max_premium);
  const highlights = (product.highlights ?? []).slice(0, 3);

  return (
    <button
      type="button"
      className={`product-row product-row--${product.category}`}
      onClick={() => onOpen(product)}
      aria-label={`查看「${product.name}」产品详情`}
    >
      <span className="product-row__index" aria-hidden="true">
        {String(index + 1).padStart(2, '0')}
      </span>
      <span className="product-row__main">
        <span className="product-row__meta">
          <span className="product-row__category">{categoryLabel(product.category)}</span>
          <span>{product.insurer}</span>
        </span>
        <span className="product-row__name">{product.name}</span>
        <span className="product-row__desc">{product.description}</span>
        <span className="product-row__tags">
          {highlights.map((item) => (
            <span className="tag" key={item}>
              {item}
            </span>
          ))}
        </span>
      </span>
      <span className="product-row__aside">
        <span className="product-row__target">
          <small>适合</small>
          {product.target_group || '以投保页面为准'}
        </span>
        <span className="product-row__price">
          <small>年缴参考</small>
          <span>
            <strong>{min === null ? '—' : `¥${formatNumber(min)}`}</strong>
            {min !== null ? <em>{max !== null && max !== min ? `– ${formatNumber(max)}` : '起'}</em> : null}
          </span>
        </span>
      </span>
      <span className="product-row__arrow" aria-hidden="true">
        <ArrowUpRight size={20} weight="regular" />
      </span>
    </button>
  );
}
