import { ArrowRight, ArrowUpRight, Check, ShieldCheck, X } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import {
  categoryLabel,
  formatMoney,
  formatNumber,
  toNumber,
} from '../lib/format';
import type { Product } from '../types';

interface ProductDialogProps {
  product: Product | null;
  onClose: () => void;
}

export function ProductDialog({ product, onClose }: ProductDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (product && !dialog.open) dialog.showModal();
    if (!product && dialog.open) dialog.close();
    document.documentElement.classList.toggle('scroll-locked', Boolean(product));
    return () => {
      document.documentElement.classList.remove('scroll-locked');
    };
  }, [product]);

  useEffect(() => {
    setImageFailed(false);
  }, [product?.id]);

  const min = toNumber(product?.min_premium);
  const max = toNumber(product?.max_premium);
  const premiumText =
    min === null
      ? '以投保时试算为准'
      : max !== null && max !== min
        ? `${formatMoney(min)} – ${formatMoney(max)} / 年`
        : `${formatMoney(min)} 起 / 年`;

  return (
    <dialog
      ref={dialogRef}
      className="product-dialog"
      aria-labelledby="product-dialog-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      {product ? (
        <div className="product-dialog__panel">
          <button
            type="button"
            className="icon-button product-dialog__close"
            onClick={onClose}
            aria-label="关闭产品详情"
          >
            <X size={20} weight="bold" />
          </button>
          <div className="product-dialog__media">
            {product.image_url && !imageFailed ? (
              <img
                src={product.image_url}
                alt={`${product.name} 产品示意图`}
                referrerPolicy="no-referrer"
                onError={() => setImageFailed(true)}
              />
            ) : (
              <div className="product-dialog__media-fallback" aria-hidden="true">
                <ShieldCheck size={68} weight="thin" />
                <span>{categoryLabel(product.category)}</span>
              </div>
            )}
            <span className="product-dialog__stamp">{categoryLabel(product.category)}</span>
          </div>
          <div className="product-dialog__body">
            <p className="eyebrow eyebrow--ink">产品详情 · {product.insurer}</p>
            <h2 id="product-dialog-title">{product.name}</h2>
            <p className="product-dialog__desc">
              {product.description || '暂无产品简介，具体保障责任以保险条款为准。'}
            </p>
            <dl className="product-dialog__facts">
              <div>
                <dt>适合人群</dt>
                <dd>{product.target_group || '以投保页面为准'}</dd>
              </div>
              <div>
                <dt>保费参考</dt>
                <dd>{premiumText}</dd>
              </div>
              <div>
                <dt>承保公司</dt>
                <dd>{product.insurer}</dd>
              </div>
              <div>
                <dt>条款名称</dt>
                <dd>{product.clause_name || '详见保险合同'}</dd>
              </div>
            </dl>
            {product.highlights && product.highlights.length > 0 ? (
              <div className="product-dialog__highlights">
                <h3>产品亮点</h3>
                <ul>
                  {product.highlights.map((item) => (
                    <li key={item}>
                      <Check size={15} weight="bold" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="product-dialog__actions">
              <Link
                className="button button--pine"
                to={`/advisor?intent=${encodeURIComponent(
                  `我想了解一下「${product.name}」这款产品，可以帮我讲讲它适合什么样的情况吗？`,
                )}`}
              >
                带着这款问顾问
                <ArrowUpRight size={17} weight="bold" aria-hidden="true" />
              </Link>
              <Link className="button button--outline" to={`/apply?product_id=${product.id}`}>
                填写投保意向
                <ArrowRight size={16} weight="bold" aria-hidden="true" />
              </Link>
            </div>
            <p className="fineprint">
              产品信息来自平台在售产品接口；保费为参考值，最终以保险公司承保及保险合同为准。
            </p>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

export function productPremiumSummary(product: Product): string {
  const min = toNumber(product.min_premium);
  const max = toNumber(product.max_premium);
  if (min === null) return '保费试算';
  if (max !== null && max !== min) {
    return `¥${formatNumber(min)}–${formatNumber(max)}`;
  }
  return `¥${formatNumber(min)} 起`;
}
