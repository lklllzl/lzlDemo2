import {
  ChatCircleDots,
  PencilSimple,
  Plus,
  SignOut,
  Trash,
  X,
} from '@phosphor-icons/react';

import { Brand } from '../Brand';
import { Spinner } from '../Feedback';
import { formatThreadTime, initialsOf } from '../../lib/format';
import type { ChatThread, UserSummary } from '../../types';

interface ThreadSidebarProps {
  threads: ChatThread[];
  activeThreadId: string | null;
  loading: boolean;
  busy: boolean;
  open: boolean;
  user: UserSummary | null;
  onClose: () => void;
  onNewThread: () => void;
  onSelect: (threadId: string) => void;
  onRename: (thread: ChatThread) => void;
  onDelete: (thread: ChatThread) => void;
  onLogout: () => void;
}

export function ThreadSidebar({
  threads,
  activeThreadId,
  loading,
  busy,
  open,
  user,
  onClose,
  onNewThread,
  onSelect,
  onRename,
  onDelete,
  onLogout,
}: ThreadSidebarProps) {
  return (
    <>
      <div
        className={`thread-scrim${open ? ' is-open' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside className={`thread-sidebar${open ? ' is-open' : ''}`} aria-label="咨询记录">
        <div className="thread-sidebar__head">
          <Brand tone="light" to="/" />
          <button
            type="button"
            className="thread-sidebar__close"
            onClick={onClose}
            aria-label="关闭咨询记录"
          >
            <X size={19} weight="bold" />
          </button>
        </div>

        <button
          type="button"
          className="new-thread-button"
          onClick={onNewThread}
          disabled={busy}
        >
          <Plus size={18} weight="bold" aria-hidden="true" />
          新建咨询
        </button>

        <div className="thread-sidebar__label">
          <span>咨询记录</span>
          <small>{threads.length}</small>
        </div>

        <div className="thread-list">
          {loading ? (
            <div className="thread-list__loading">
              <Spinner size={18} label="正在加载咨询记录" />
              <span>正在读取咨询记录…</span>
            </div>
          ) : threads.length === 0 ? (
            <div className="thread-list__empty">
              <ChatCircleDots size={26} weight="thin" aria-hidden="true" />
              <p>还没有咨询记录。</p>
              <span>新建一个，把问题说出来。</span>
            </div>
          ) : (
            threads.map((thread) => {
              const active = thread.id === activeThreadId;
              return (
                <div
                  key={thread.id}
                  className={`thread-item${active ? ' is-active' : ''}`}
                >
                  <button
                    type="button"
                    className="thread-item__main"
                    onClick={() => onSelect(thread.id)}
                    aria-current={active ? 'true' : undefined}
                    disabled={busy}
                  >
                    <span className="thread-item__title">{thread.title}</span>
                    <span className="thread-item__time">
                      {formatThreadTime(thread.updated_at || thread.created_at)}
                    </span>
                  </button>
                  <div className="thread-item__actions">
                    <button
                      type="button"
                      className="thread-item__action"
                      onClick={() => onRename(thread)}
                      aria-label={`重命名会话：${thread.title}`}
                      title="重命名"
                      disabled={busy}
                    >
                      <PencilSimple size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="thread-item__action thread-item__action--danger"
                      onClick={() => onDelete(thread)}
                      aria-label={`删除会话：${thread.title}`}
                      title="删除"
                      disabled={busy}
                    >
                      <Trash size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="thread-sidebar__account">
          <span className="avatar avatar--light" aria-hidden="true">
            {initialsOf(user?.display_name || user?.username || '安')}
          </span>
          <div className="thread-sidebar__identity">
            <strong>{user?.display_name || user?.username || '安心保用户'}</strong>
            <small>{user?.email}</small>
          </div>
          <button
            type="button"
            className="thread-sidebar__logout"
            onClick={onLogout}
            aria-label="退出登录"
            title="退出登录"
          >
            <SignOut size={18} aria-hidden="true" />
          </button>
        </div>
      </aside>
    </>
  );
}
