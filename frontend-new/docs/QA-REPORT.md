# QA 记录

验证日期：2026-12-26

环境：Windows，Node v24.18.1 / npm 11.16.0，Python 3.14.0，Edge（Playwright `playwright-core` 驱动，headless），后端使用 `agent-service/.venv` 与真实 PostgreSQL（192.168.150.101:5432 / insurance）。

后端启动方式（Windows 需要项目原入口的 SelectorEventLoop）：

```powershell
cd agent-service
.\.venv\Scripts\python.exe -m app.main
```

前端生产构建验证服务：

```powershell
cd frontend-new
npm run build
npm run preview -- --host 127.0.0.1 --port 4174
```

## 一、构建与静态检查

| 检查 | 结果 |
| --- | --- |
| `npx tsc -b --pretty false` | 通过，0 error |
| `npm run build` | 通过，Vite 6.4.6，生成 `dist/` |
| 1440×900 页面横向溢出 | home / login / register / advisor / apply 均为 0 |
| 390×844 页面横向溢出 | home / login / advisor / apply(第 1、2 步) 均为 0 |
| 最终截屏流程 console error / pageerror | 0 |

## 二、后端 HTTP（真实数据库；测试账号随后已清理）

| 场景 | 实际结果 |
| --- | --- |
| 合法注册 | 201，返回 `access_token`、`expires_in=604800`、用户信息；响应不含 `password_hash` |
| 数据库中的密码 | `$argon2id$...`（Argon2id），不是明文 |
| 重复用户名注册 | 409 `USERNAME_ALREADY_EXISTS` + 中文提示 |
| 重复邮箱注册 | 409 `EMAIL_ALREADY_EXISTS` + 中文提示 |
| 字段非法（用户名为空、邮箱格式、弱密码、带空格密码） | 422，`detail[0].msg` 为对应中文校验信息 |
| 用户名登录 / 邮箱登录（邮箱大写） | 均 200 |
| 错误密码 | 401 `INVALID_CREDENTIALS`，统一提示「用户名或密码错误，请重新输入」 |
| 不带 token 访问 `/auth/me` | 401 `UNAUTHORIZED` |
| 伪造 token 访问 `/auth/me` | 401 `UNAUTHORIZED` |
| 正确 token 访问 `/auth/me` | 200，返回用户 |
| `/auth/logout` 后旧 token 再访问 `/auth/me` | 401（jti 已进入黑名单） |
| `demo / demo123456` | 200（占位 password_hash 已重置为 Argon2id） |
| 既有 `GET /api/v1/products`、`/health` | 与改动前一致：200 |

另外直接调用认证 Service 验证了：注册→重复注册→邮箱/用户名登录→错误密码→token 解码→`/me`→退出后失效；然后清理了测试数据。

## 三、真实浏览器流程（Playwright + Edge，生产构建 `vite preview`）

### 认证与守卫

1. 访客访问 `/advisor` → 跳到 `/login?redirect=%2Fadvisor`。
2. 登录页空提交 → 「请输入用户名或邮箱」「请输入密码」。
3. 错误账号密码 → 原地 `.form-alert` 显示「用户名或密码错误，请重新输入」。
4. 点击「立即注册」→ 保留 `redirect=/advisor`。
5. 注册时两次密码不一致 → 「两次输入的密码不一致」；修正后提交 → 自动登录 → 回到 `/advisor`。
6. `localStorage` 中存在 `anxinbao.auth.v1`；刷新后仍在 `/advisor` 且历史消息恢复。
7. 退出登录 → 本地凭证清空，页头变回访客；再用旧 token 请求 `/auth/me` 为 401。
8. 退出后访问 `/advisor` → 回到登录页；伪造 token 写入 localStorage 后再访问 `/advisor` → `/auth/me` 401 → 本地凭证清除 → 登录页。
9. 使用邮箱（大写）重新登录成功。
10. 重复用户名/邮箱注册分别显示对应字段错误并聚焦。

### 首页与产品

1. `/api/v1/products` 真实返回 12 款产品，页面渲染 12 行。
2. 点击「保障年轮」里的医疗险 → 列表变为 3 行并滚动到产品区。
3. 搜索「医疗」→ 6 行并显示「共 6 款产品 · 搜索「医疗」」。
4. 搜索不存在的关键字 → 空状态「没有找到对应的产品」；点击「查看全部产品」恢复 12 行。
5. 点击「重疾险」标签 → 3 行。
6. 点击产品行 → 详情 dialog 打开；点击遮罩 / 关闭按钮 / `Escape` 可关闭。
7. 移动端产品详情 dialog 在 390×844 内完整显示且可滚动。

### 智能顾问

1. 新账号无会话时显示欢迎页与 4 条建议话题。
2. 输入「你好」按 Enter → SSE 流返回后端规则寒暄回复；回复结束后输入框恢复可用。
3. 首次发送后新会话自动创建，会话标题自动改为「你好」，会话列表数目更新。
4. 刷新页面 → 登录态保持，消息数 2 条，回复内容仍在。
5. 点击铅笔重命名 → dialog 内改名「初次咨询 · 你好」→ 保存后列表同步更新。
6. 点击删除 → 确认 dialog → 删除成功 → 回到欢迎页，列表 0 条。
7. 移动端点击菜单按钮 → 左侧会话栏从左侧滑入；点遮罩或关闭按钮可收起；发送消息与输入区位置正常。
8. 停止生成：发送流式请求期间按钮切换为停止；调用 `AbortController.abort()`，保留已生成内容（代码路径已实现并检查，未做长回复实测）。
9. 带 `?intent=` 的产品详情/意向单跳转：进入顾问页后输入框预填对应文字、URL 参数被清理、显示提示 toast；不会自动发送。

### 投保意向

1. `/apply?product_id=1/4` 用真实产品数据显示产品详情和右侧摘要。
2. 未填年龄继续 → 「请填写整数年龄」；正常填写后进入下一步。
3. 填写年龄 32、预算 3000 → 刷新页面 → 再次进入第二步，年龄/预算从 localStorage 草稿恢复。
4. 三题健康告知选择「否」→ 核对页 4 行摘要 → 交给顾问页生成完整意向文本。
5. 点击「带着这份意向去问顾问」→ 跳到 `/advisor`，输入框含完整意向单文本（未自动发送）。
6. 移动端整页（含右侧摘要/页脚）无横向溢出；截图显示步骤条、卡片、摘要分层正常。

## 四、截图

所有截图均为最终生产构建（`http://127.0.0.1:4174`）的真实页面，位于 `docs/screenshots/`：

| 文件 | 说明 |
| --- | --- |
| `home-desktop.png` / `home-desktop-full.png` | 首页首屏 / 1440 整页 |
| `home-mobile.png` / `home-mobile-full.png` | 首页 390 首屏 / 整页 |
| `product-dialog-desktop.png` | 1440 产品详情 dialog |
| `login-desktop.png` / `login-mobile.png` | 登录页 1440 / 390 |
| `register-desktop.png` | 注册页 1440 |
| `advisor-welcome-desktop.png` | 顾问欢迎页 1440 |
| `advisor-chat-desktop.png` | 顾问对话 1440（真实后端回复） |
| `advisor-chat-mobile.png` | 顾问对话 390 |
| `advisor-sidebar-mobile.png` | 移动端咨询记录侧栏 |
| `apply-review-desktop.png` | 投保意向核对 1440 |
| `apply-handoff-desktop.png` | 交给顾问 1440 |
| `apply-step1-mobile.png` / `apply-step2-mobile.png` | 移动端投保意向第 1 / 2 步 |

## 五、清理

QA 使用的临时账号 `qa_e2e_*`、`qa_shot_*` 及其 `chat_threads`（2 条）、`checkpoints`（6 行）、`checkpoint_blobs`（6 行）、`checkpoint_writes`（10 行）已删除。当前数据库仅保留原有 `demo` 用户（密码摘要已由占位值重置为 Argon2id）和原来的 12 条会话。

## 六、补充修复：普通提问没有输出

现象：用户问「你是谁」或普通问题时，用户消息已经出现，但助手气泡一直停在「正在整理回复…」；只有规则寒暄和 fallback 节点的固定回复能显示。

原因：`ChatService.chat_stream` 只读取 v3 `astream_events(...).messages` 投影。该投影只包含主图直接产生的消息，闲聊子图里由模型生成的回复不在其中；所以模型的输出虽然已被后端生成并写入 checkpoint（刷新历史后能看到），却没有作为 SSE `message` 事件推给前端。

修复：`agent-service/app/modules/chat/service.py` 改用 `agent.astream(..., stream_mode="messages", subgraphs=True, version="v2")`，同时收集主图与子图的 `AIMessage` / `AIMessageChunk` 文本增量；跳过 `route` 意图识别节点的结构化输出分片。SSE 的 `event: message` / `event: done` 协议与接口路径不变。

验证：

| 场景 | 结果 |
| --- | --- |
| 修复前用 httpx 调 `/chat`，消息「你是谁」 | 仅收到 `event: done`，没有 `message` 事件 |
| 修复后同一请求 | 26 个 `event: message` 文本分片 + 1 个 `event: done`；合并后为完整中文回复 |
| 修复后历史接口 `/chat-threads/{id}/messages` | 包含用户消息和完整助手回复 |
| Playwright 经指向修复后后端的 `vite preview` 登录并发送「你是谁」 | 气泡逐步显示完整回复「我是保险智能客服，专门协助处理保险产品、投保和理赔相关的问题。你想了解哪方面的保险业务呢？」；console error 0 |
| 直接调用 Agent 验证 `stream_mode="messages"` | 规则寒暄、LLM 闲聊、fallback 三类回复都能产出内容；意图识别分片不进入用户输出 |

验证使用的 `qa_dbg_*` 临时用户、2 条调试会话、3 个仅用于实验的 checkpoint 线程（总计清理 checkpoints 35 行、checkpoint_blobs 30 行、checkpoint_writes 67 行）均已删除；用户自己注册的账号和会话没有改动。修复后需要重启正在运行的后端进程，让新代码生效。
