import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle,
  ClipboardText,
  Coins,
  Heartbeat,
  ShieldCheck,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { InlineError, Spinner } from '../components/Feedback';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { useToast } from '../context/ToastContext';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  EMPTY_DRAFT,
  clearDraft,
  readDraft,
  writeDraft,
  type ApplyDraft,
  type HealthKey,
} from '../lib/apply-draft';
import { listProducts } from '../lib/api';
import {
  categoryLabel,
  formatMoney,
  formatNumber,
  toNumber,
} from '../lib/format';
import type { Product } from '../types';

const STEPS = [
  { key: 'product', label: '确认产品' },
  { key: 'insured', label: '被保险人' },
  { key: 'health', label: '健康告知' },
  { key: 'review', label: '核对意向' },
  { key: 'handoff', label: '交给顾问' },
];

const RELATION_OPTIONS = ['本人', '配偶', '子女', '父母', '其他'];

const HEALTH_QUESTIONS: Array<{
  key: HealthKey;
  short: string;
  question: string;
}> = [
  {
    key: 'hospitalized',
    short: '近两年住院或手术史',
    question: '近两年内，是否住过院，或做过需要全身麻醉的手术？',
  },
  {
    key: 'chronic',
    short: '慢性疾病或长期用药',
    question: '是否曾被医生建议长期服药或复查，例如高血压、糖尿病、心脑血管疾病？',
  },
  {
    key: 'underwriting',
    short: '曾被拒保、加费或除外',
    question: '是否曾被保险公司拒保、延期、加费或除外承保？',
  },
];

export function ApplyPage() {
  usePageTitle('投保意向');
  const notify = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<ApplyDraft>(EMPTY_DRAFT);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const initializedRef = useRef(false);
  const draftRef = useRef<ApplyDraft>(EMPTY_DRAFT);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    listProducts(undefined, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setProducts(data);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(reason instanceof Error ? reason.message : '产品加载失败');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [reloadKey]);

  const selectedProduct = useMemo(
    () => products.find((product) => product.id === selectedId) ?? null,
    [products, selectedId],
  );

  // 首次加载完成后，从 URL 读取 product_id；查不到就展示产品选择
  useEffect(() => {
    if (initializedRef.current || loading) return;
    initializedRef.current = true;
    const raw = searchParams.get('product_id');
    const productId = raw ? Number(raw) : NaN;
    if (Number.isFinite(productId) && products.some((product) => product.id === productId)) {
      setSelectedId(productId);
      const saved = readDraft(productId);
      const next = saved ?? EMPTY_DRAFT;
      draftRef.current = next;
      setDraft(next);
    }
  }, [loading, products, searchParams]);

  function loadDraftFor(productId: number) {
    const saved = readDraft(productId);
    const next = saved ?? EMPTY_DRAFT;
    draftRef.current = next;
    setDraft(next);
  }

  function updateDraft(patch: Partial<ApplyDraft>) {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraft(next);
    if (selectedId !== null) writeDraft(selectedId, next);
  }

  function updateHealth(key: HealthKey, value: boolean) {
    const next: ApplyDraft = {
      ...draftRef.current,
      health: { ...draftRef.current.health, [key]: value },
    };
    draftRef.current = next;
    setDraft(next);
    if (selectedId !== null) writeDraft(selectedId, next);
    if (errors[key]) {
      setErrors((current) => ({ ...current, [key]: '' }));
    }
  }

  function selectProduct(productId: number) {
    setSelectedId(productId);
    loadDraftFor(productId);
    setStep(0);
    setErrors({});
    setSearchParams({ product_id: String(productId) }, { replace: true });
  }

  function changeProduct() {
    setSelectedId(null);
    setStep(0);
    setErrors({});
    setSearchParams({}, { replace: true });
  }

  function resetDraft() {
    if (selectedId === null) return;
    clearDraft(selectedId);
    draftRef.current = EMPTY_DRAFT;
    setDraft(EMPTY_DRAFT);
    setErrors({});
    notify('已清空这份意向单', 'info');
  }

  function validateStep(target: number): boolean {
    if (target === 0) {
      if (!selectedProduct) {
        setErrors({ product: '请先选择一款想了解的产品' });
        return false;
      }
      return true;
    }
    if (target === 1) {
      const next: Record<string, string> = {};
      const age = Number(draft.age);
      if (draft.age === '' || !Number.isFinite(age) || !Number.isInteger(age)) {
        next.age = '请填写整数年龄';
      } else if (age < 0 || age > 100) {
        next.age = '年龄需在 0–100 岁之间';
      }
      if (draft.budget !== '') {
        const budget = Number(draft.budget);
        if (!Number.isFinite(budget) || budget < 0) {
          next.budget = '请输入不小于 0 的预算金额，或留空';
        } else if (budget > 10_000_000) {
          next.budget = '预算金额过大，请确认后再填';
        }
      }
      if (!RELATION_OPTIONS.includes(draft.relation)) next.relation = '请选择与被保险人的关系';
      setErrors(next);
      return Object.keys(next).length === 0;
    }
    if (target === 2) {
      const next: Record<string, string> = {};
      HEALTH_QUESTIONS.forEach((item) => {
        if (draft.health[item.key] === null) next[item.key] = '请选择「是」或「否」';
      });
      setErrors(next);
      return Object.keys(next).length === 0;
    }
    return true;
  }

  function nextStep() {
    const target = step + 1;
    if (!validateStep(step)) return;
    setErrors({});
    setStep(target);
    scrollToTop();
  }

  function previousStep() {
    setErrors({});
    setStep((current) => Math.max(0, current - 1));
    scrollToTop();
  }

  function goToStep(target: number) {
    if (target === step) return;
    if (target < step) {
      setErrors({});
      setStep(target);
      scrollToTop();
    }
  }

  function scrollToTop() {
    document.getElementById('apply-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const healthFlags = HEALTH_QUESTIONS.filter((item) => draft.health[item.key] === true);

  const intentMessage = useMemo(() => {
    if (!selectedProduct) return '';
    const budget = draft.budget === '' ? '暂未确定' : `约 ${formatMoney(draft.budget)} / 年`;
    const age = draft.age === '' ? '未填写' : `${draft.age} 岁`;
    const health =
      healthFlags.length === 0
        ? '以上健康告知事项均回答「否」'
        : `有 ${healthFlags.length} 项需要进一步确认：${healthFlags
            .map((item) => item.short)
            .join('、')}`;
    return [
      '你好，我想请你帮我确认一份投保意向：',
      `产品：${selectedProduct.name}（${selectedProduct.insurer} · ${categoryLabel(selectedProduct.category)}）`,
      `被保险人：${draft.relation}，${age}，${draft.hasMedicalInsurance ? '已有基本医保' : '暂无基本医保'}`,
      `年缴预算：${budget}`,
      `健康告知：${health}`,
      '请帮我看看这款产品是否合适，以及下一步需要准备什么。',
    ].join('\n');
  }, [draft, healthFlags, selectedProduct]);

  function handoffToAdvisor() {
    if (!selectedProduct) return;
    navigate(`/advisor?intent=${encodeURIComponent(intentMessage)}`);
  }

  function onSubmitGuard(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    nextStep();
  }

  const min = toNumber(selectedProduct?.min_premium);
  const max = toNumber(selectedProduct?.max_premium);
  const premiumText =
    min === null
      ? '以投保时试算为准'
      : max !== null && max !== min
        ? `${formatMoney(min)} – ${formatMoney(max)} / 年`
        : `${formatMoney(min)} 起 / 年`;

  return (
    <div className="site-page apply-page">
      <SiteHeader />
      <main className="apply-main" id="apply-top">
        <div className="shell">
          <header className="apply-head">
            <div>
              <p className="eyebrow eyebrow--ink">COVERAGE INTENT</p>
              <h1>
                把想法，整理成
                <br />
                一份<span className="marker">意向单</span>。
              </h1>
            </div>
            <p>
              这里不收费，也不提交正式投保。
              先把你关心的情况记下来，再带着它去问智能顾问，或者回到商城继续比较。
            </p>
          </header>

          <ol className="apply-steps" aria-label="投保意向步骤">
            {STEPS.map((item, index) => {
              const isDone = index < step;
              const isCurrent = index === step;
              return (
                <li
                  key={item.key}
                  className={`apply-step${isDone ? ' is-done' : ''}${
                    isCurrent ? ' is-current' : ''
                  }`}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  <button
                    type="button"
                    onClick={() => goToStep(index)}
                    disabled={index > step}
                    aria-label={`第 ${index + 1} 步：${item.label}${
                      isDone ? '（已完成）' : isCurrent ? '（当前）' : ''
                    }`}
                  >
                    <span className="apply-step__num">
                      {isDone ? <Check size={15} weight="bold" aria-hidden="true" /> : index + 1}
                    </span>
                    <span className="apply-step__label">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          {loading ? (
            <div className="apply-loading" role="status">
              <Spinner size={22} label="正在读取产品目录" />
              <span>正在读取产品目录…</span>
            </div>
          ) : loadError ? (
            <InlineError message={loadError} onRetry={() => setReloadKey((value) => value + 1)} />
          ) : (
            <div className="apply-layout">
              <section className="apply-card" aria-live="polite">
                {step === 0 ? (
                  <StepProduct
                    product={selectedProduct}
                    products={products}
                    onSelect={selectProduct}
                    onChangeProduct={changeProduct}
                    error={errors.product}
                  />
                ) : null}
                {step === 1 && selectedProduct ? (
                  <StepInsured
                    draft={draft}
                    errors={errors}
                    onChange={updateDraft}
                  />
                ) : null}
                {step === 2 && selectedProduct ? (
                  <StepHealth draft={draft} errors={errors} onChange={updateHealth} />
                ) : null}
                {step === 3 && selectedProduct ? (
                  <StepReview
                    product={selectedProduct}
                    draft={draft}
                    healthFlags={healthFlags}
                    onEdit={goToStep}
                  />
                ) : null}
                {step === 4 && selectedProduct ? (
                  <StepHandoff message={intentMessage} onHandoff={handoffToAdvisor} />
                ) : null}

                {step < 4 ? (
                  <form className="apply-actions" onSubmit={onSubmitGuard}>
                    {step > 0 ? (
                      <button type="button" className="button button--ghost" onClick={previousStep}>
                        <ArrowLeft size={16} weight="bold" aria-hidden="true" />
                        上一步
                      </button>
                    ) : (
                      <span />
                    )}
                    <button type="submit" className="button button--pine button--large">
                      {step === 3 ? '核对无误，下一步' : '下一步'}
                      <ArrowRight size={17} weight="bold" aria-hidden="true" />
                    </button>
                  </form>
                ) : null}
              </section>

              <aside className="apply-aside">
                {selectedProduct ? (
                  <>
                    <p className="eyebrow eyebrow--ink">当前意向</p>
                    <h2>{selectedProduct.name}</h2>
                    <p className="apply-aside__insurer">
                      {selectedProduct.insurer} · {categoryLabel(selectedProduct.category)}
                    </p>
                    <p className="apply-aside__premium">
                      <small>参考保费</small>
                      <strong>{premiumText}</strong>
                    </p>
                    <dl>
                      <div>
                        <dt>适合人群</dt>
                        <dd>{selectedProduct.target_group || '以投保页面为准'}</dd>
                      </div>
                      <div>
                        <dt>被保险人</dt>
                        <dd>
                          {draft.relation}
                          {draft.age ? ` · ${draft.age} 岁` : ''}
                        </dd>
                      </div>
                      <div>
                        <dt>年缴预算</dt>
                        <dd>{draft.budget ? `${formatMoney(draft.budget)} / 年` : '暂未填写'}</dd>
                      </div>
                    </dl>
                    <div className="apply-aside__progress">
                      <span>已填写步骤</span>
                      <strong>
                        {step} / {STEPS.length - 1}
                      </strong>
                    </div>
                    <div className="apply-aside__note">
                      <ShieldCheck size={18} weight="duotone" aria-hidden="true" />
                      <p>
                        填写内容只保存在这台设备的浏览器里。
                        只有你点击发送后，内容才会进入顾问对话。
                      </p>
                    </div>
                    {step > 0 ? (
                      <button type="button" className="link-button" onClick={resetDraft}>
                        <ArrowCounterClockwise size={14} aria-hidden="true" />
                        清空这份意向单
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <p className="eyebrow eyebrow--ink">从哪里开始</p>
                    <h2>先选一款想了解的产品</h2>
                    <p>
                      不用急着决定。选一款感兴趣的产品，把情况记下来，
                      再和顾问一起判断它是否适合你。
                    </p>
                    <div className="apply-aside__note">
                      <ClipboardText size={18} weight="duotone" aria-hidden="true" />
                      <p>填写意向单不会扣款，也不会生成正式保单。</p>
                    </div>
                  </>
                )}
              </aside>
            </div>
          )}

          <p className="apply-disclaimer">
            本页是投保意向整理工具，不构成承保承诺。正式投保时，请以保险公司的健康告知、核保结论和保险合同为准。
            <Link to="/advisor">
              直接问顾问
              <ArrowUpRight size={14} weight="bold" aria-hidden="true" />
            </Link>
          </p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

/* ------------------------------ 各步骤 ------------------------------ */

function StepHeading({
  index,
  title,
  description,
  icon,
}: {
  index: number;
  title: string;
  description: string;
  icon?: React.ReactNode;
}) {
  return (
    <header className="step-head">
      <span className="step-head__num" aria-hidden="true">
        {String(index).padStart(2, '0')}
      </span>
      <div>
        <h2>
          {icon}
          {title}
        </h2>
        <p>{description}</p>
      </div>
    </header>
  );
}

function StepProduct({
  product,
  products,
  onSelect,
  onChangeProduct,
  error,
}: {
  product: Product | null;
  products: Product[];
  onSelect: (productId: number) => void;
  onChangeProduct: () => void;
  error?: string;
}) {
  if (!product) {
    return (
      <div className="step-product-chooser">
        <StepHeading
          index={1}
          title="先选一款想了解的产品"
          description="从在售目录里选一款，或者回到商城对比后再来。"
        />
        {error ? (
          <p className="field__error" role="alert">
            <WarningCircle size={15} weight="fill" aria-hidden="true" />
            {error}
          </p>
        ) : null}
        <div className="chooser-grid">
          {products.map((item) => (
            <button
              key={item.id}
              type="button"
              className="chooser-card"
              onClick={() => onSelect(item.id)}
            >
              <span className="chooser-card__cat">{categoryLabel(item.category)}</span>
              <strong>{item.name}</strong>
              <small>{item.insurer}</small>
              <span className="chooser-card__price">
                {item.min_premium !== null ? `¥${formatNumber(item.min_premium)} 起 / 年` : '以试算为准'}
                <ArrowUpRight size={15} weight="bold" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="step-product">
      <StepHeading
        index={1}
        title="确认你想了解的产品"
        description="先核对产品名称与承保公司，再继续填写被保险人信息。"
      />
      <div className="step-product__card">
        <div className="step-product__media">
          {product.image_url ? (
            <img src={product.image_url} alt="" referrerPolicy="no-referrer" />
          ) : (
            <span aria-hidden="true">{categoryLabel(product.category)}</span>
          )}
        </div>
        <div className="step-product__body">
          <span className="tag">{categoryLabel(product.category)}</span>
          <h3>{product.name}</h3>
          <p className="step-product__insurer">{product.insurer}</p>
          <p className="step-product__desc">{product.description}</p>
          <dl>
            <div>
              <dt>适合人群</dt>
              <dd>{product.target_group || '以投保页面为准'}</dd>
            </div>
            <div>
              <dt>参考保费</dt>
              <dd>
                {toNumber(product.min_premium) === null
                  ? '以投保时试算为准'
                  : `${formatMoney(product.min_premium)}${
                      toNumber(product.max_premium) !== null &&
                      product.max_premium !== product.min_premium
                        ? ` – ${formatMoney(product.max_premium)}`
                        : ''
                    } / 年`}
              </dd>
            </div>
          </dl>
          {product.highlights && product.highlights.length > 0 ? (
            <div className="step-product__tags">
              {product.highlights.map((item) => (
                <span className="tag tag--small" key={item}>
                  {item}
                </span>
              ))}
            </div>
          ) : null}
          <div className="step-product__links">
            <button type="button" className="link-button" onClick={onChangeProduct}>
              换一款产品
            </button>
            <Link className="link-button" to={`/advisor?intent=${encodeURIComponent(
              `我想先了解一下「${product.name}」这款产品，可以帮我讲讲吗？`,
            )}`}>
              先问问顾问
              <ArrowUpRight size={14} weight="bold" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function StepInsured({
  draft,
  errors,
  onChange,
}: {
  draft: ApplyDraft;
  errors: Record<string, string>;
  onChange: (patch: Partial<ApplyDraft>) => void;
}) {
  return (
    <div>
      <StepHeading
        index={2}
        title="这份保障，是为谁准备？"
        description="这些信息用来帮顾问理解你的情况，不会用于其他用途。"
      />

      <fieldset className="form-fieldset">
        <legend>
          被保险人与你的关系
          <span className="field__optional">必填</span>
        </legend>
        <div className="choice-row">
          {RELATION_OPTIONS.map((item) => (
            <label className="choice" key={item}>
              <input
                type="radio"
                name="relation"
                value={item}
                checked={draft.relation === item}
                onChange={() => onChange({ relation: item })}
              />
              <span>{item}</span>
            </label>
          ))}
        </div>
        {errors.relation ? (
          <p className="field__error" role="alert">
            <WarningCircle size={15} weight="fill" aria-hidden="true" />
            {errors.relation}
          </p>
        ) : null}
      </fieldset>

      <div className="form-grid form-grid--insured">
        <div className={`field${errors.age ? ' has-error' : ''}`}>
          <div className="field__top">
            <label htmlFor="apply-age">被保险人年龄</label>
          </div>
          <div className="input-wrap input-wrap--suffix">
            <input
              id="apply-age"
              className="input"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              placeholder="如 30"
              value={draft.age}
              onChange={(event) => onChange({ age: event.target.value })}
              aria-invalid={Boolean(errors.age)}
              aria-describedby={errors.age ? 'apply-age-error' : undefined}
            />
            <span className="input-suffix">周岁</span>
          </div>
          {errors.age ? (
            <p className="field__error" id="apply-age-error" role="alert">
              <WarningCircle size={15} weight="fill" aria-hidden="true" />
              {errors.age}
            </p>
          ) : null}
        </div>

        <div className={`field${errors.budget ? ' has-error' : ''}`}>
          <div className="field__top">
            <label htmlFor="apply-budget">每年愿意投入的预算</label>
            <span className="field__optional">选填</span>
          </div>
          <div className="input-wrap input-wrap--suffix">
            <span className="input-prefix">¥</span>
            <input
              id="apply-budget"
              className="input"
              type="number"
              inputMode="numeric"
              min={0}
              step={100}
              placeholder="如 3000"
              value={draft.budget}
              onChange={(event) => onChange({ budget: event.target.value })}
              aria-invalid={Boolean(errors.budget)}
              aria-describedby={errors.budget ? 'apply-budget-error' : undefined}
            />
            <span className="input-suffix">/ 年</span>
          </div>
          {errors.budget ? (
            <p className="field__error" id="apply-budget-error" role="alert">
              <WarningCircle size={15} weight="fill" aria-hidden="true" />
              {errors.budget}
            </p>
          ) : (
            <p className="field__hint">只是一个参考范围，之后可以随时调整。</p>
          )}
        </div>
      </div>

      <fieldset className="form-fieldset">
        <legend>是否已有基本医保？</legend>
        <div className="choice-row">
          <label className="choice">
            <input
              type="radio"
              name="medical-insurance"
              checked={draft.hasMedicalInsurance}
              onChange={() => onChange({ hasMedicalInsurance: true })}
            />
            <span>有，职工医保或居民医保</span>
          </label>
          <label className="choice">
            <input
              type="radio"
              name="medical-insurance"
              checked={!draft.hasMedicalInsurance}
              onChange={() => onChange({ hasMedicalInsurance: false })}
            />
            <span>暂时没有</span>
          </label>
        </div>
      </fieldset>
    </div>
  );
}

function StepHealth({
  draft,
  errors,
  onChange,
}: {
  draft: ApplyDraft;
  errors: Record<string, string>;
  onChange: (key: HealthKey, value: boolean) => void;
}) {
  return (
    <div>
      <StepHeading
        index={3}
        title="先做一次简单的健康梳理"
        description="这不是正式的健康告知，也不会得出核保结论。如实记下，方便顾问提醒你需要注意的地方。"
        icon={<Heartbeat size={21} aria-hidden="true" />}
      />
      <div className="health-list">
        {HEALTH_QUESTIONS.map((item, index) => (
          <fieldset key={item.key} className="health-item">
            <legend>
              <span className="health-item__num" aria-hidden="true">
                {index + 1}
              </span>
              {item.question}
            </legend>
            <div className="choice-row choice-row--compact">
              <label className="choice">
                <input
                  type="radio"
                  name={`health-${item.key}`}
                  checked={draft.health[item.key] === false}
                  onChange={() => onChange(item.key, false)}
                />
                <span>否</span>
              </label>
              <label className="choice choice--warn">
                <input
                  type="radio"
                  name={`health-${item.key}`}
                  checked={draft.health[item.key] === true}
                  onChange={() => onChange(item.key, true)}
                />
                <span>是</span>
              </label>
            </div>
            {errors[item.key] ? (
              <p className="field__error" role="alert">
                <WarningCircle size={15} weight="fill" aria-hidden="true" />
                {errors[item.key]}
              </p>
            ) : null}
          </fieldset>
        ))}
      </div>
      <div className="health-note">
        <WarningCircle size={19} weight="duotone" aria-hidden="true" />
        <p>
          如果有回答「是」的项目，不需要在这里展开细节。
          正式投保时，保险公司会按它的健康告知问卷进行核保。
        </p>
      </div>
    </div>
  );
}

function StepReview({
  product,
  draft,
  healthFlags,
  onEdit,
}: {
  product: Product;
  draft: ApplyDraft;
  healthFlags: Array<{ key: HealthKey; short: string; question: string }>;
  onEdit: (step: number) => void;
}) {
  return (
    <div>
      <StepHeading
        index={4}
        title="核对这份意向单"
        description="看看有没有需要修改的地方。确认后，就可以把它带给智能顾问。"
        icon={<ClipboardText size={21} aria-hidden="true" />}
      />
      <div className="review-card">
        <div className="review-card__row">
          <span>想了解的产品</span>
          <div>
            <strong>{product.name}</strong>
            <small>
              {product.insurer} · {categoryLabel(product.category)}
            </small>
          </div>
          <button type="button" className="link-button" onClick={() => onEdit(0)}>
            修改
          </button>
        </div>
        <div className="review-card__row">
          <span>被保险人</span>
          <div>
            <strong>
              {draft.relation}
              {draft.age ? `，${draft.age} 岁` : ''}
            </strong>
            <small>{draft.hasMedicalInsurance ? '已有基本医保' : '暂无基本医保'}</small>
          </div>
          <button type="button" className="link-button" onClick={() => onEdit(1)}>
            修改
          </button>
        </div>
        <div className="review-card__row">
          <span>年缴预算</span>
          <div>
            <strong>
              {draft.budget ? `${formatMoney(draft.budget)} / 年` : '暂未确定'}
            </strong>
            <small>投保时以实际试算为准</small>
          </div>
          <button type="button" className="link-button" onClick={() => onEdit(1)}>
            修改
          </button>
        </div>
        <div className="review-card__row">
          <span>健康告知</span>
          <div>
            <strong>
              {healthFlags.length === 0
                ? '以上情况均回答「否」'
                : `${healthFlags.length} 项回答「是」`}
            </strong>
            <small>
              {healthFlags.length === 0
                ? '仍以正式投保时的健康告知为准'
                : healthFlags.map((item) => item.short).join('、')}
            </small>
          </div>
          <button type="button" className="link-button" onClick={() => onEdit(2)}>
            修改
          </button>
        </div>
      </div>
      {healthFlags.length > 0 ? (
        <div className="health-note health-note--warn">
          <WarningCircle size={19} weight="duotone" aria-hidden="true" />
          <p>
            有需要进一步确认的健康情况。建议把具体情况告诉顾问，并在正式投保时如实完成保险公司的健康告知。
          </p>
        </div>
      ) : null}
    </div>
  );
}

function StepHandoff({
  message,
  onHandoff,
}: {
  message: string;
  onHandoff: () => void;
}) {
  return (
    <div>
      <StepHeading
        index={5}
        title="下一步，把它带给顾问"
        description="点击下面的按钮会打开智能顾问，并把这段意向填进输入框。你还可以改完再发送。"
        icon={<CheckCircle size={22} weight="duotone" aria-hidden="true" />}
      />
      <pre className="intent-preview">{message}</pre>
      <div className="handoff-actions">
        <button type="button" className="button button--pine button--large" onClick={onHandoff}>
          带着这份意向去问顾问
          <ArrowUpRight size={18} weight="bold" aria-hidden="true" />
        </button>
        <span>不会自动发送，也不会产生任何费用。</span>
      </div>
      <div className="handoff-steps">
        <div>
          <Coins size={19} weight="duotone" aria-hidden="true" />
          <span>预算只是参考，顾问会帮你判断优先级。</span>
        </div>
        <div>
          <Heartbeat size={19} weight="duotone" aria-hidden="true" />
          <span>正式投保前，仍需完成保险公司的健康告知。</span>
        </div>
        <div>
          <ShieldCheck size={19} weight="duotone" aria-hidden="true" />
          <span>最终保障责任以保险合同和承保结论为准。</span>
        </div>
      </div>
    </div>
  );
}
