import { ArrowUpRight, SignOut } from '@phosphor-icons/react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { initialsOf } from '../lib/format';
import { Brand } from './Brand';

const NAV_ITEMS = [
  { label: '保险产品', to: '/#products' },
  { label: '智能顾问', to: '/advisor' },
  { label: '投保意向', to: '/apply' },
];

export function SiteHeader() {
  const { status, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const notify = useToast();

  async function handleLogout() {
    await logout();
    notify('已退出登录', 'success');
    navigate('/');
  }

  return (
    <header className="site-header">
      <div className="shell site-header__inner">
        <Brand />
        <nav className="site-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const active =
              item.to === '/#products'
                ? location.pathname === '/' && location.hash === '#products'
                : location.pathname === item.to;
            return (
              <Link
                key={item.to}
                className={`site-nav__link${active ? ' is-active' : ''}`}
                to={item.to}
                onClick={(event) => {
                  if (item.to === '/#products' && location.pathname === '/' && location.hash === '#products') {
                    event.preventDefault();
                    document
                      .getElementById('products')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="site-header__actions">
          {status === 'authenticated' && user ? (
            <>
              <Link className="header-user" to="/advisor" title="进入我的顾问">
                <span className="avatar" aria-hidden="true">
                  {initialsOf(user.display_name || user.username)}
                </span>
                <span className="header-user__name">
                  {user.display_name || user.username}
                </span>
              </Link>
              <button
                type="button"
                className="header-logout"
                onClick={() => void handleLogout()}
                aria-label="退出登录"
              >
                <SignOut size={18} weight="bold" aria-hidden="true" />
                <span>退出</span>
              </button>
            </>
          ) : status === 'guest' ? (
            <>
              <Link className="header-login" to="/login">
                登录
              </Link>
              <Link className="button button--small button--pine" to="/register">
                免费注册
                <ArrowUpRight size={15} weight="bold" aria-hidden="true" />
              </Link>
            </>
          ) : (
            <span className="header-checking" aria-hidden="true" />
          )}
        </div>
      </div>
    </header>
  );
}
