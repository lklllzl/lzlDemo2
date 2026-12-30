import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  MagnifyingGlass,
  X,
} from '@phosphor-icons/react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import { CoverageDial } from '../components/CoverageDial';
import { InlineError } from '../components/Feedback';
import { ProductDialog } from '../components/ProductDialog';
import { ProductRow } from '../components/ProductRow';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { usePageTitle } from '../hooks/usePageTitle';
import { listProducts } from '../lib/api';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  categoryLabel,
  isInsuranceCategory,
} from '../lib/format';
import type { InsuranceCategory, Product } from '../types';

type CategoryFilter = InsuranceCategory | 'all';

const EMPTY_COUNTS: Record<InsuranceCategory, number> = {
  medical: 0,
  critical_illness: 0,
  life: 0,
  accident: 0,
};

const SKELETON_ROWS = [0, 1, 2, 3];

export function HomePage() {
  usePageTitle();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listProducts(undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setProducts(data);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : '产品目录加载失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey]);

  const counts = useMemo(() => {
    const next = { ...EMPTY_COUNTS };
    products.forEach((product) => {
      if (isInsuranceCategory(product.category)) next[product.category] += 1;
    });
    return next;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return products.filter((product) => {
      if (category !== 'all' && product.category !== category) return false;
      if (!keyword) return true;
      const haystack = [
        product.name,
        product.insurer,
        product.description ?? '',
        product.target_group ?? '',
        categoryLabel(product.category),
        ...(product.highlights ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(keyword);
    });
  }, [category, products, query]);

  function goToProducts() {
    document.getElementById('products')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function selectFromDial(next: CategoryFilter) {
    setCategory(next);
    goToProducts();
  }

  function resetFilters() {
    setCategory('all');
    setQuery('');
  }

  function openProduct(product: Product) {
    setSelectedProduct(product);
  }

  return (
    <div className="site-page">
      <SiteHeader />
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero__grain" aria-hidden="true" />
          <div className="shell hero__inner">
            <div className="hero__copy">
              <p className="hero__kicker">
                <span className="hero__kicker-line" aria-hidden="true" />
                安心保 · 保障规划
              </p>
              <h1 id="hero-title">
                把不确定，
                <br />
                交给<span className="hero__accent">确定的筹划</span>。
              </h1>
              <p className="hero__lede">
                医疗、重疾、寿险、意外，四类保障摆在一起看清。
                拿不准的地方，就把你的情况说给安心顾问听。
              </p>
              <div className="hero__actions">
                <Link className="button button--lime button--large" to="/advisor">
                  问问安心顾问
                  <ArrowUpRight size={19} weight="bold" aria-hidden="true" />
                </Link>
                <a className="hero__scroll-link" href="#products">
                  先看产品
                  <ArrowDown size={16} weight="bold" aria-hidden="true" />
                </a>
              </div>
              <p className="hero__aside">
                先了解，再选择。顾问只帮你理清需要，不替你做决定。
              </p>
            </div>
            <div className="hero__visual">
              <CoverageDial
                counts={counts}
                total={products.length}
                active={category}
                loading={loading}
                onSelect={selectFromDial}
              />
            </div>
          </div>
        </section>

        <section className="catalogue" id="products" aria-labelledby="catalogue-title">
          <div className="shell">
            <header className="catalogue__head">
              <div>
                <p className="eyebrow eyebrow--ink">保障目录 · CATALOGUE</p>
                <h2 id="catalogue-title">
                  按你在意的事，
                  <br />
                  挑一份<span className="marker">保障</span>
                </h2>
              </div>
              <p className="catalogue__intro">
                每款产品的承保公司、适合人群与参考保费都摆在明面上。
                从一种担心开始，慢慢找到合适的组合。
              </p>
            </header>

            <div className="catalogue__controls">
              <div className="category-tabs" role="tablist" aria-label="按险种筛选产品">
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === 'all'}
                  className={`category-tab${category === 'all' ? ' is-active' : ''}`}
                  onClick={() => setCategory('all')}
                >
                  <span>全部</span>
                  <small>{products.length}</small>
                </button>
                {CATEGORY_ORDER.map((key) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={category === key}
                    className={`category-tab${category === key ? ' is-active' : ''}`}
                    onClick={() => setCategory(key)}
                  >
                    <span>{CATEGORY_META[key].label}</span>
                    <small>{counts[key]}</small>
                  </button>
                ))}
              </div>
              <label className="search-field">
                <MagnifyingGlass size={18} aria-hidden="true" />
                <span className="sr-only">搜索产品</span>
                <input
                  type="search"
                  value={query}
                  placeholder="搜索产品、公司或亮点"
                  onChange={(event) => setQuery(event.target.value)}
                />
                {query ? (
                  <button
                    type="button"
                    aria-label="清空搜索"
                    className="search-field__clear"
                    onClick={() => setQuery('')}
                  >
                    <X size={15} weight="bold" />
                  </button>
                ) : null}
              </label>
            </div>

            <div className="catalogue__status">
              <span>
                {loading ? '正在读取保障目录…' : `共 ${filteredProducts.length} 款产品`}
                {query ? ` · 搜索「${query.trim()}」` : ''}
              </span>
              {!loading && (category !== 'all' || query) ? (
                <button type="button" className="link-button" onClick={resetFilters}>
                  清除筛选
                  <X size={13} weight="bold" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {error ? (
              <InlineError message={error} onRetry={() => setReloadKey((value) => value + 1)} />
            ) : null}

            {loading ? (
              <div className="product-list" aria-label="产品加载中">
                {SKELETON_ROWS.map((item) => (
                  <div className="product-row product-row--skeleton" key={item} aria-hidden="true">
                    <span className="skeleton skeleton--index" />
                    <span className="product-row__main">
                      <span className="skeleton skeleton--meta" />
                      <span className="skeleton skeleton--name" />
                      <span className="skeleton skeleton--line" />
                    </span>
                    <span className="product-row__aside">
                      <span className="skeleton skeleton--line" />
                    </span>
                  </div>
                ))}
              </div>
            ) : !error && filteredProducts.length > 0 ? (
              <div className="product-list">
                {filteredProducts.map((product, index) => (
                  <ProductRow
                    key={product.id}
                    product={product}
                    index={index}
                    onOpen={openProduct}
                  />
                ))}
              </div>
            ) : !error ? (
              <div className="catalogue-empty">
                <span className="catalogue-empty__seal" aria-hidden="true">
                  无
                </span>
                <h3>没有找到对应的产品</h3>
                <p>换一个关键词，或者清除筛选后再看看。</p>
                <button type="button" className="button button--outline" onClick={resetFilters}>
                  查看全部产品
                  <ArrowRight size={16} weight="bold" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        </section>

        <section className="consult-band" aria-labelledby="consult-title">
          <div className="shell consult-band__inner">
            <div>
              <p className="eyebrow eyebrow--ink">拿不准？先聊一聊</p>
              <h2 id="consult-title">
                把情况说清楚，
                <br />
                比急着选一份更重要。
              </h2>
            </div>
            <div className="consult-band__aside">
              <p>
                年龄、职业、预算、已有的保障——都可以告诉顾问。
                它会把问题问细，把思路讲明白，再一起看产品。
              </p>
              <Link className="button button--pine button--large" to="/advisor">
                开始一次咨询
                <ArrowUpRight size={19} weight="bold" aria-hidden="true" />
              </Link>
              <small>对话会保存在你的账户中，随时可以回来继续。</small>
            </div>
            <span className="consult-band__deco" aria-hidden="true">
              问
            </span>
          </div>
        </section>
      </main>
      <SiteFooter />
      <ProductDialog
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
      />
    </div>
  );
}
