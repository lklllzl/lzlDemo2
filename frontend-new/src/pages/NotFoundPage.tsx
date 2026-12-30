import { ArrowLeft, Compass } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';

import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { usePageTitle } from '../hooks/usePageTitle';

export function NotFoundPage() {
  usePageTitle('页面没有找到');
  return (
    <div className="site-page">
      <SiteHeader />
      <main className="not-found">
        <div className="shell not-found__inner">
          <span className="not-found__code" aria-hidden="true">
            404
          </span>
          <p className="eyebrow eyebrow--ink">
            <Compass size={15} aria-hidden="true" />
            走到一条还没修好的路上
          </p>
          <h1>这一页，暂时没有内容。</h1>
          <p>可能是地址写错了，也可能它已经被移走。回到首页，重新找一条路。</p>
          <Link to="/" className="button button--pine button--large">
            <ArrowLeft size={17} weight="bold" aria-hidden="true" />
            回到安心保首页
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
