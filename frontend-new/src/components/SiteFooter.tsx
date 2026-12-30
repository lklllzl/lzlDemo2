import { ArrowUpRight } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';

import { Brand } from './Brand';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell site-footer__inner">
        <div className="site-footer__brand">
          <Brand tone="light" />
          <p>
            把复杂的条款讲清楚，
            <br />
            把选择的余地留给你。
          </p>
        </div>
        <nav className="site-footer__nav" aria-label="页脚导航">
          <div>
            <span className="site-footer__label">看看</span>
            <Link to="/#products">保险产品</Link>
            <Link to="/advisor">智能顾问</Link>
            <Link to="/apply">投保意向</Link>
          </div>
          <div>
            <span className="site-footer__label">账户</span>
            <Link to="/login">登录</Link>
            <Link to="/register">注册</Link>
            <Link to="/advisor">
              我的咨询
              <ArrowUpRight size={13} aria-hidden="true" />
            </Link>
          </div>
        </nav>
      </div>
      <div className="shell site-footer__legal">
        <p>
          保险产品信息与保费试算仅供参考，具体保障责任、等待期、免责条款以保险合同及保险公司最终承保结论为准。
        </p>
        <span>© 2026 安心保 · 保险优选平台</span>
      </div>
    </footer>
  );
}
