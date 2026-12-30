import { ArrowLeft, LockSimple } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { Brand } from './Brand';

const CHAPTERS = ['医疗险', '重疾险', '寿险', '意外险'];

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <aside className="auth-story">
        <div className="auth-story__top">
          <Brand tone="light" />
        </div>
        <div className="auth-story__body">
          <p className="auth-story__kicker">安心保 · 保障规划</p>
          <h1>
            先安顿好今天，
            <br />
            再从容走向<span>明天</span>。
          </h1>
          <p className="auth-story__text">
            保险不是一份让人焦虑的清单。
            先把需要理清，再把选择做稳。
          </p>
        </div>
        <div className="auth-story__foot">
          <ol className="auth-story__chapters" aria-label="四类保障">
            {CHAPTERS.map((label, index) => (
              <li key={label}>
                <span aria-hidden="true">0{index + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          <p className="auth-story__safe">
            <LockSimple size={15} weight="bold" aria-hidden="true" />
            密码经 Argon2 加密后才保存，不会以明文留存
          </p>
        </div>
        <span className="auth-story__orbit auth-story__orbit--one" aria-hidden="true" />
        <span className="auth-story__orbit auth-story__orbit--two" aria-hidden="true" />
        <span className="auth-story__glyph" aria-hidden="true">
          安
        </span>
      </aside>
      <main className="auth-main">
        <div className="auth-main__top">
          <div className="auth-mobile-brand">
            <Brand />
          </div>
          <Link to="/" className="auth-back">
            <ArrowLeft size={15} weight="bold" aria-hidden="true" />
            返回首页
          </Link>
        </div>
        <div className="auth-card">{children}</div>
        <p className="auth-main__fineprint">
          你的账户仅用于保存咨询记录与登录状态。
        </p>
      </main>
    </div>
  );
}
