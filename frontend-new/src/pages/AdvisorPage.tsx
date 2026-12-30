import {
  ArrowUpRight,
  ClipboardText,
  FileText,
  House,
  List,
  PaperPlaneRight,
  Plus,
  ShieldCheck,
  Stop,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { Dialog } from '../components/Dialog';
import { Spinner } from '../components/Feedback';
import { MessageContent } from '../components/advisor/MessageContent';
import { ThreadSidebar } from '../components/advisor/ThreadSidebar';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  ApiError,
  createChatThread,
  deleteChatThread,
  getChatHistory,
  listChatThreads,
  renameChatThread,
  streamChat,
} from '../lib/api';
import {
  attachAdditionalInfo,
  normalizeAdditionalInfo,
  sectionPathText,
} from '../lib/additional-info';
import { categoryLabel, formatMoney } from '../lib/format';
import type {
  ChatMessage,
  ChatThread,
  ClauseSource,
  PlanInterruptPayload,
} from '../types';

interface UiMessage extends ChatMessage {
  id: string;
}

const DEFAULT_TITLES = new Set(['新咨询', '新会话', '保险咨询']);

const SUGGESTIONS = [
  {
    label: '先认识一下',
    text: '你好呀，想先了解一下你能帮我做什么。',
  },
  {
    label: '从预算开始',
    text: '我 30 岁，有医保，每年预算 3000 元左右，想先把医疗险配好，可以怎么考虑？',
  },
  {
    label: '条款里的免赔额',
    text: '医疗险里的免赔额是什么意思？对实际报销影响大吗？',
  },
  {
    label: '想转人工',
    text: '可以帮我转人工客服吗？',
  },
];

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function AdvisorPage() {
  usePageTitle('智能顾问');
  const { user, logout } = useAuth();
  const notify = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [input, setInput] = useState('');
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadThreadsKey, setReloadThreadsKey] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [renameTarget, setRenameTarget] = useState<ChatThread | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ChatThread | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedSource, setSelectedSource] = useState<ClauseSource | null>(null);
  // 方案保存前的人工确认，来自后端interrupt事件或会话历史
  const [interrupt, setInterrupt] = useState<PlanInterruptPayload | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const historySeqRef = useRef(0);
  const msgSeqRef = useRef(0);
  const intentAppliedRef = useRef(false);

  const activeThread = useMemo(
    () => threads.find((thread) => thread.id === activeThreadId) ?? null,
    [activeThreadId, threads],
  );

  const loadMessages = useCallback(async (threadId: string) => {
    const seq = ++historySeqRef.current;
    setLoadingMessages(true);
    setError(null);
    try {
      const history = await getChatHistory(threadId);
      if (seq !== historySeqRef.current) return;
      setMessages(
        history.messages.map((message, index) => ({
          id: `history-${threadId}-${index}`,
          role: message.role,
          content: message.content,
          additionalInfo: message.additional_info
            ? normalizeAdditionalInfo(message.additional_info)
            : undefined,
        })),
      );
      setInterrupt(history.interrupt ?? null);
    } catch (reason) {
      if (seq !== historySeqRef.current) return;
      if (reason instanceof ApiError && reason.status === 401) return;
      setMessages([]);
      setError(errorText(reason, '会话历史加载失败，请稍后重试'));
    } finally {
      if (seq === historySeqRef.current) setLoadingMessages(false);
    }
  }, []);

  // 首次进入：加载咨询记录，并打开最近的一条
  useEffect(() => {
    let ignore = false;
    setLoadingThreads(true);
    setError(null);
    (async () => {
      try {
        const loaded = await listChatThreads();
        if (ignore) return;
        setThreads(loaded);
        if (loaded.length > 0) {
          setActiveThreadId(loaded[0].id);
          void loadMessages(loaded[0].id);
        } else {
          setActiveThreadId(null);
          setMessages([]);
        }
      } catch (reason) {
        if (ignore) return;
        if (reason instanceof ApiError && reason.status === 401) return;
        setError(errorText(reason, '咨询记录加载失败，请稍后重试'));
      } finally {
        if (!ignore) setLoadingThreads(false);
      }
    })();
    return () => {
      ignore = true;
    };
  }, [loadMessages, reloadThreadsKey]);

  // 离开页面时停止正在进行的流式请求
  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  // 从产品详情带来的问题：填入输入框，不自动发送
  useEffect(() => {
    if (intentAppliedRef.current) return;
    intentAppliedRef.current = true;
    const intent = searchParams.get('intent');
    if (!intent) return;
    setInput(intent);
    notify('已把问题带到输入框，发送前可以继续修改', 'info');
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete('intent');
        return next;
      },
      { replace: true },
    );
    window.setTimeout(() => textareaRef.current?.focus(), 80);
  }, [notify, searchParams, setSearchParams]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: sending ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages, sending]);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 148)}px`;
  }, [input]);

  function handleSelectThread(threadId: string) {
    setSidebarOpen(false);
    if (sending || threadId === activeThreadId) return;
    setActiveThreadId(threadId);
    setMessages([]);
    setError(null);
    setInterrupt(null);
    void loadMessages(threadId);
  }

  async function handleNewThread() {
    if (sending) return;
    setError(null);
    try {
      const thread = await createChatThread('新咨询');
      historySeqRef.current += 1;
      setThreads((current) => [thread, ...current]);
      setActiveThreadId(thread.id);
      setMessages([]);
      setInterrupt(null);
      setLoadingMessages(false);
      setSidebarOpen(false);
      window.setTimeout(() => textareaRef.current?.focus(), 60);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) return;
      notify(errorText(reason, '新建咨询失败，请稍后重试'), 'error');
    }
  }

  function updateAssistantMessage(id: string, update: (message: UiMessage) => UiMessage) {
    setMessages((current) =>
      current.map((message) => (message.id === id ? update(message) : message)),
    );
  }

  async function applyAutoTitle(threadId: string, title: string, previousTitle: string) {
    if (!DEFAULT_TITLES.has(previousTitle)) return;
    const nextTitle = title.replace(/\s+/g, ' ').trim().slice(0, 20) || '新咨询';
    try {
      const updated = await renameChatThread(threadId, nextTitle);
      setThreads((current) => [
        updated,
        ...current.filter((thread) => thread.id !== updated.id),
      ]);
    } catch {
      // 自动命名失败不影响对话本身
    }
  }

  async function sendMessage(override?: string) {
    const content = (override ?? input).trim();
    if (!content || sending) return;

    setError(null);
    setInput('');
    setSending(true);
    setInterrupt(null);

    let threadId = activeThreadId;
    let previousTitle = activeThread?.title ?? '新咨询';
    try {
      if (!threadId) {
        const thread = await createChatThread('新咨询');
        threadId = thread.id;
        previousTitle = thread.title;
        historySeqRef.current += 1;
        setThreads((current) => [thread, ...current]);
        setActiveThreadId(thread.id);
        setMessages([]);
      }

      msgSeqRef.current += 1;
      const seq = msgSeqRef.current;
      const userId = `local-user-${seq}`;
      const assistantId = `local-assistant-${seq}`;
      setMessages((current) => [
        ...current,
        { id: userId, role: 'user', content },
        { id: assistantId, role: 'assistant', content: '' },
      ]);

      const controller = new AbortController();
      abortRef.current = controller;
      let receivedChunk = false;

      try {
        await streamChat(
          threadId,
          content,
          {
            onMessage: (chunk) => {
              if (!chunk) return;
              receivedChunk = true;
              updateAssistantMessage(assistantId, (message) => ({
                ...message,
                content: message.content + chunk,
              }));
            },
            onAdditionalInfo: (raw) => {
              const info = normalizeAdditionalInfo(raw);
              setMessages((current) => {
                const next = attachAdditionalInfo(current, info);
                return next;
              });
            },
            onInterrupt: (payload) => {
              setInterrupt(payload);
            },
          },
          controller.signal,
        );
      } catch (reason) {
        if (isAbort(reason)) {
          setMessages((current) =>
            current.filter(
              (message) => !(message.id === assistantId && message.content === ''),
            ),
          );
          return;
        }
        if (reason instanceof ApiError && reason.status === 401) return;
        setError(errorText(reason, '消息发送失败，请稍后重试'));
        setMessages((current) =>
          current.filter(
            (message) =>
              !(message.id === assistantId && message.content === '') &&
              !(message.id === userId && !receivedChunk),
          ),
        );
        if (!receivedChunk) setInput(content);
        return;
      } finally {
        abortRef.current = null;
      }

      setMessages((current) =>
        current.filter(
          (message) => !(message.id === assistantId && message.content === ''),
        ),
      );
      void applyAutoTitle(threadId, content, previousTitle);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) return;
      setError(errorText(reason, '消息发送失败，请稍后重试'));
      setInput(content);
    } finally {
      setSending(false);
    }
  }

  function stopGeneration() {
    abortRef.current?.abort();
  }

  /** 回应后端的方案确认：同意则保存方案，拒绝则继续调整 */
  async function sendDecision(action: 'approve' | 'reject') {
    if (!activeThreadId || sending) return;
    setError(null);
    setSending(true);
    setInterrupt(null);

    msgSeqRef.current += 1;
    const seq = msgSeqRef.current;
    const assistantId = `local-assistant-${seq}`;
    setMessages((current) => [
      ...current,
      { id: assistantId, role: 'assistant', content: '' },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    let receivedChunk = false;
    try {
      await streamChat(
        activeThreadId,
        null,
        {
          onMessage: (chunk) => {
            if (!chunk) return;
            receivedChunk = true;
            updateAssistantMessage(assistantId, (message) => ({
              ...message,
              content: message.content + chunk,
            }));
          },
          onAdditionalInfo: (raw) => {
            const info = normalizeAdditionalInfo(raw);
            setMessages((current) => attachAdditionalInfo(current, info));
          },
          onInterrupt: (payload) => {
            setInterrupt(payload);
          },
        },
        controller.signal,
        action === 'approve'
          ? { action }
          : { action, reject_reason: '用户需要继续调整方案' },
      );
    } catch (reason) {
      if (!isAbort(reason)) {
        setError(errorText(reason, '操作失败，请稍后重试'));
        // 失败时恢复确认框，方便用户重试
        if (!receivedChunk) setInterrupt(interrupt);
      }
    } finally {
      abortRef.current = null;
      setSending(false);
    }

    setMessages((current) =>
      current.filter((message) => !(message.id === assistantId && message.content === '')),
    );
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (!sending) void sendMessage();
  }

  function openRename(thread: ChatThread) {
    setRenameTarget(thread);
    setRenameValue(thread.title);
    setRenameError(null);
  }

  async function submitRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!renameTarget || renaming) return;
    const title = renameValue.trim();
    if (!title) {
      setRenameError('请输入会话名称');
      return;
    }
    if (title.length > 200) {
      setRenameError('会话名称最多 200 个字');
      return;
    }
    setRenaming(true);
    setRenameError(null);
    try {
      const updated = await renameChatThread(renameTarget.id, title);
      setThreads((current) => [
        updated,
        ...current.filter((thread) => thread.id !== updated.id),
      ]);
      setRenameTarget(null);
      notify('会话已重命名', 'success');
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) return;
      setRenameError(errorText(reason, '重命名失败，请稍后重试'));
    } finally {
      setRenaming(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    const targetId = deleteTarget.id;
    setDeleting(true);
    try {
      await deleteChatThread(targetId);
      const remaining = threads.filter((thread) => thread.id !== targetId);
      setThreads(remaining);
      setDeleteTarget(null);
      notify('会话已删除', 'success');
      if (activeThreadId === targetId) {
        historySeqRef.current += 1;
        const next = remaining[0] ?? null;
        setActiveThreadId(next?.id ?? null);
        setMessages([]);
        setLoadingMessages(false);
        if (next) void loadMessages(next.id);
      }
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) return;
      notify(errorText(reason, '删除失败，请稍后重试'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function handleLogout() {
    await logout();
    notify('已退出登录', 'success');
    navigate('/');
  }

  const showWelcome = !loadingMessages && messages.length === 0;

  return (
    <div className="advisor-page">
      <ThreadSidebar
        threads={threads}
        activeThreadId={activeThreadId}
        loading={loadingThreads}
        busy={sending}
        open={sidebarOpen}
        user={user}
        onClose={() => setSidebarOpen(false)}
        onNewThread={() => void handleNewThread()}
        onSelect={handleSelectThread}
        onRename={openRename}
        onDelete={setDeleteTarget}
        onLogout={() => void handleLogout()}
      />

      <main className="chat-main">
        <header className="advisor-topbar">
          <div className="advisor-topbar__left">
            <button
              type="button"
              className="icon-button advisor-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="打开咨询记录"
            >
              <List size={21} weight="bold" />
            </button>
            <div className="advisor-topbar__title">
              <span className="advisor-state">
                <i aria-hidden="true" />
                安心顾问
              </span>
              <h1>{activeThread?.title ?? '新咨询'}</h1>
            </div>
          </div>
          <div className="advisor-topbar__right">
            <Link
              className="advisor-topbar__link"
              to="/apply"
              aria-label="投保意向"
              title="投保意向"
            >
              <ClipboardText size={16} aria-hidden="true" />
              <span>投保意向</span>
            </Link>
            <Link
              className="advisor-topbar__link"
              to="/"
              aria-label="保险商城"
              title="保险商城"
            >
              <House size={16} aria-hidden="true" />
              <span>保险商城</span>
            </Link>
            <button
              type="button"
              className="icon-button advisor-mobile-new"
              onClick={() => void handleNewThread()}
              aria-label="新建咨询"
              disabled={sending}
            >
              <Plus size={20} weight="bold" />
            </button>
          </div>
        </header>

        <div className="chat-scroll">
          <div className="chat-thread">
            {error ? (
              <div className="chat-alert" role="alert">
                <WarningCircle size={20} weight="duotone" aria-hidden="true" />
                <span>{error}</span>
                <div className="chat-alert__actions">
                  {error.includes('加载失败') ? (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => setReloadThreadsKey((value) => value + 1)}
                    >
                      重试
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setError(null)}
                    aria-label="关闭错误提示"
                  >
                    <X size={16} weight="bold" />
                  </button>
                </div>
              </div>
            ) : null}

            {loadingMessages ? (
              <div className="chat-loading" role="status">
                <Spinner size={22} label="正在加载对话" />
                <span>正在读取这段对话…</span>
              </div>
            ) : showWelcome ? (
              <section className="chat-welcome" aria-labelledby="welcome-title">
                <span className="chat-welcome__seal" aria-hidden="true">
                  安
                </span>
                <p className="eyebrow eyebrow--ink">ANXINBAO ADVISOR</p>
                <h1 id="welcome-title">你好，我是安心顾问。</h1>
                <p className="chat-welcome__lede">
                  告诉我你的年龄、预算和正在考虑的事。
                  我会先把问题问清楚，再一起看合不合适。
                </p>
                <div className="chat-welcome__prompts">
                  <span>也可以从这些话题开始</span>
                  {SUGGESTIONS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void sendMessage(item.text)}
                      disabled={sending}
                    >
                      <span className="chat-welcome__prompt-label">{item.label}</span>
                      <span className="chat-welcome__prompt-text">{item.text}</span>
                      <ArrowUpRight size={16} weight="bold" aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <p className="chat-welcome__note">
                  <ShieldCheck size={16} aria-hidden="true" />
                  对话会保存在咨询记录里，下次可以接着聊。
                </p>
              </section>
            ) : (
              <div className="message-list" aria-live="polite">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`message message--${message.role}`}
                  >
                    {message.role === 'assistant' ? (
                      <span className="message__avatar" aria-hidden="true">
                        安
                      </span>
                    ) : null}
                    <div className="message__body">
                      {message.role === 'assistant' ? (
                        <span className="message__author">安心顾问</span>
                      ) : null}
                      <div className="message__bubble">
                        {message.content ? (
                          message.role === 'assistant' ? (
                            <MessageContent
                              message={message}
                              onSourceClick={setSelectedSource}
                            />
                          ) : (
                            <p className="message__user-text">{message.content}</p>
                          )
                        ) : (
                          <span className="typing" aria-label="安心顾问正在整理回复">
                            <i />
                            <i />
                            <i />
                            <em>正在整理回复…</em>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div ref={bottomRef} />
          </div>
        </div>

        <div className="composer-area">
          <div className="composer">
            <label className="sr-only" htmlFor="advisor-input">
              输入你的问题
            </label>
            <textarea
              id="advisor-input"
              ref={textareaRef}
              rows={1}
              value={input}
              placeholder="说说你的年龄、预算和担心的事…"
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleComposerKeyDown}
              aria-label="给安心顾问发消息"
            />
            {sending ? (
              <button
                type="button"
                className="composer__send composer__send--stop"
                onClick={stopGeneration}
                aria-label="停止生成"
                title="停止生成"
              >
                <Stop size={17} weight="fill" />
              </button>
            ) : (
              <button
                type="button"
                className="composer__send"
                onClick={() => void sendMessage()}
                disabled={!input.trim()}
                aria-label="发送消息"
                title="发送消息"
              >
                <PaperPlaneRight size={19} weight="fill" />
              </button>
            )}
          </div>
          <div className="composer__foot">
            <span>
              {sending
                ? '安心顾问正在回复，你可以随时停止'
                : 'Enter 发送 · Shift + Enter 换行'}
            </span>
            <span>回答仅供参考，具体以保险条款为准</span>
          </div>
        </div>
      </main>

      <Dialog
        open={renameTarget !== null}
        onClose={() => {
          if (!renaming) setRenameTarget(null);
        }}
        title="重命名会话"
      >
        <form className="dialog-form" onSubmit={(event) => void submitRename(event)}>
          <label className="field__top" htmlFor="rename-thread-input">
            会话名称
          </label>
          <input
            id="rename-thread-input"
            className="input input--plain"
            value={renameValue}
            onChange={(event) => {
              setRenameValue(event.target.value);
              if (renameError) setRenameError(null);
            }}
            maxLength={200}
            autoFocus
            placeholder="给这段咨询起个名字"
            aria-invalid={Boolean(renameError)}
            aria-describedby={renameError ? 'rename-thread-error' : undefined}
          />
          {renameError ? (
            <p className="field__error" id="rename-thread-error" role="alert">
              <WarningCircle size={15} weight="fill" aria-hidden="true" />
              {renameError}
            </p>
          ) : null}
          <div className="dialog__actions">
            <button
              type="button"
              className="button button--ghost"
              onClick={() => setRenameTarget(null)}
              disabled={renaming}
            >
              取消
            </button>
            <button type="submit" className="button button--pine" disabled={renaming}>
              {renaming ? <Spinner size={16} label="正在保存" /> : null}
              保存名称
            </button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="删除这段咨询？"
      >
        <p className="dialog-text">
          「{deleteTarget?.title}」的聊天记录与顾问上下文都会被删除，且无法恢复。
        </p>
        <div className="dialog__actions">
          <button
            type="button"
            className="button button--ghost"
            onClick={() => setDeleteTarget(null)}
            disabled={deleting}
          >
            先留着
          </button>
          <button
            type="button"
            className="button button--danger"
            onClick={() => void confirmDelete()}
            disabled={deleting}
          >
            {deleting ? <Spinner size={16} label="正在删除" /> : null}
            删除
          </button>
        </div>
      </Dialog>

      <Dialog
        open={interrupt !== null}
        onClose={() => {
          if (!sending) void sendDecision('reject');
        }}
        title="确认这份保险方案"
        className="dialog--wide"
      >
        {interrupt ? (
          <div className="dialog-form">
            <div className="plan-confirm">
              <h3>{interrupt.plan?.plan_name ?? '保险推荐方案'}</h3>
              {interrupt.plan?.summary ? (
                <p className="dialog-text">{interrupt.plan.summary}</p>
              ) : null}
              {interrupt.plan?.annual_premium_budget ? (
                <p className="dialog-text">
                  年度预算参考：{formatMoney(interrupt.plan.annual_premium_budget)} / 年
                </p>
              ) : null}
              <ul className="plan-confirm__items">
                {(interrupt.plan?.items ?? []).map((item, index) => (
                  <li key={`${item.product_id ?? index}`}>
                    <div className="plan-confirm__head">
                      <strong>{item.product_name ?? '保险产品'}</strong>
                      {item.category ? <span>{categoryLabel(item.category)}</span> : null}
                    </div>
                    {item.recommendation_reason ? <p>{item.recommendation_reason}</p> : null}
                    {item.annual_premium_budget ? (
                      <small>预算 {formatMoney(item.annual_premium_budget)} / 年</small>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
            <div className="dialog__actions">
              <button
                type="button"
                className="button button--ghost"
                onClick={() => void sendDecision('reject')}
                disabled={sending}
              >
                继续调整
              </button>
              <button
                type="button"
                className="button button--pine"
                onClick={() => void sendDecision('approve')}
                disabled={sending}
              >
                {sending ? <Spinner size={16} label="正在保存" /> : null}
                确认保存
              </button>
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={selectedSource !== null}
        onClose={() => setSelectedSource(null)}
        title="条款引用"
        className="dialog--wide"
      >
        {selectedSource ? (
          <div className="source-detail">
            <p className="eyebrow eyebrow--ink">
              <FileText size={14} aria-hidden="true" /> 来源条款
            </p>
            <h3>
              {selectedSource.clause_name ||
                selectedSource.document_name ||
                sectionPathText(selectedSource)}
            </h3>
            {selectedSource.section_path ? (
              <p className="source-detail__path">{sectionPathText(selectedSource)}</p>
            ) : null}
            <div className="source-detail__content">
              {selectedSource.content || '这条引用暂时没有可展示的正文。'}
            </div>
            <p className="source-detail__id">
              来源编号 {selectedSource.source_id}
            </p>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
