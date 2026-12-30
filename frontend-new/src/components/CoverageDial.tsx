import type { InsuranceCategory } from '../types';
import { CATEGORY_META, CATEGORY_ORDER } from '../lib/format';

interface CoverageDialProps {
  counts: Record<InsuranceCategory, number>;
  total: number;
  active: InsuranceCategory | 'all';
  loading?: boolean;
  onSelect: (value: InsuranceCategory | 'all') => void;
}

const RADIUS = 156;
const GAP = 1.8;

export function CoverageDial({
  counts,
  total,
  active,
  loading = false,
  onSelect,
}: CoverageDialProps) {
  const safeTotal = total > 0 ? total : 1;
  let cursor = 0;
  const segments = CATEGORY_ORDER.map((category) => {
    const share = total > 0 ? (counts[category] / safeTotal) * 100 : 25;
    const segment = { category, share, offset: cursor };
    cursor += share;
    return segment;
  });

  const activeMeta = active === 'all' ? null : CATEGORY_META[active];
  const centerValue = loading ? '···' : String(active === 'all' ? total : counts[active]);

  return (
    <div className="dial" aria-label="保障覆盖一览">
      <div className="dial__stage">
        <svg className="dial__svg" viewBox="0 0 400 400" aria-hidden="true">
          <circle className="dial__track" cx="200" cy="200" r={RADIUS} pathLength={100} />
          {!loading &&
            segments.map(({ category, share, offset }) => {
              if (counts[category] === 0) return null;
              const dash = Math.max(share - GAP, 0.5);
              return (
                <circle
                  key={category}
                  className={`dial__segment dial__segment--${category}${
                    active === category ? ' is-active' : ''
                  }${active !== 'all' && active !== category ? ' is-dimmed' : ''}`}
                  cx="200"
                  cy="200"
                  r={RADIUS}
                  pathLength={100}
                  strokeDasharray={`${dash} ${100 - dash}`}
                  strokeDashoffset={-offset}
                />
              );
            })}
          <circle className="dial__inner-ring" cx="200" cy="200" r="118" />
        </svg>
        <div className="dial__center">
          <span className="dial__value">{centerValue}</span>
          <strong>{activeMeta ? activeMeta.label : '款在售产品'}</strong>
          <small>
            {activeMeta ? activeMeta.blurb : loading ? '正在读取产品目录' : '四类保障，一处看清'}
          </small>
          {active !== 'all' ? (
            <button type="button" className="dial__reset" onClick={() => onSelect('all')}>
              看全部
            </button>
          ) : null}
        </div>
      </div>
      <div className="dial__legend" role="group" aria-label="按险种查看产品">
        {CATEGORY_ORDER.map((category) => {
          const meta = CATEGORY_META[category];
          const isActive = active === category;
          return (
            <button
              key={category}
              type="button"
              className={`dial__legend-item dial__legend-item--${category}${
                isActive ? ' is-active' : ''
              }`}
              aria-pressed={isActive}
              onClick={() => onSelect(isActive ? 'all' : category)}
            >
              <span className="dial__legend-dot" aria-hidden="true" />
              <span className="dial__legend-label">{meta.label}</span>
              <span className="dial__legend-count">{counts[category]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
