# 安心保 · 新前端（frontend-new）

独立重建的新前端。原有 `frontend/` 文件夹未做任何修改，所有新界面代码都在本目录内。

新前端使用 **React 18 + TypeScript + Vite 6**，界面按任务提供的 **Oil UI** 设计规范（`frontend-duo.zip` 中的 `references/oil/entry.md`、`references/light-path.md`、`references/visual-language.md`）从零实现。

> 说明：该压缩包里的 Oil UI 是一套界面设计与实现规范（含设计北极星、版式、视觉语言和验收规则），不是可以 `npm install` 的运行时组件库；本次按 Oil UI 的单一方向路线实现界面，没有引入第二套同类 UI 库，也没有生成对比版。

## 设计与交互

**方向：松墨编辑风。** 用月白纸面、松烟墨绿和少量嫩芽黄，像一本写给家庭的保障手册，而不是一张铺满渐变的营销页。

- 展示字体：Noto Serif SC；界面与正文：Noto Sans SC。两者都通过 `@fontsource-variable` 本地打包，不依赖外网字体。
- 主强调色只有一种嫩芽黄（`#d9f063`），用于深色首屏的主操作、选中状态和提示；风险/错误状态使用克制的朱砂色。
- 首页首屏是可交互的「保障年轮」：用产品接口返回的真实分类数量绘制，点击任一险种可筛选下方产品。
- 产品列表采用编辑部目录式的行排版，而不是同质化的卡片墙；点击行打开原生 `<dialog>` 产品详情。
- 登录、注册使用左右分栏的编辑式版面，窄屏只保留表单并显示品牌。
- 智能顾问使用「深色咨询记录侧栏 + 纸面对话区」；消息支持 Markdown / GFM、引用来源、产品与保单附加信息卡。
- 保险意向页把原前端的「投保流程演示」改成一份不扣款、不伪造成交的本地意向单，最后把整理好的问题带入顾问输入框。
- 动效克制：首屏入场、筛选/悬停反馈、侧栏滑入、消息输入指示、弹窗进入；支持 `prefers-reduced-motion`。
- 响应式：1440×900 与 390×844 均无横向溢出；桌面、手机均有验证截图为证（见 `docs/screenshots/`）。

## 路由

| 路径 | 页面 | 访问要求 |
| --- | --- | --- |
| `/` | 保险商城（产品目录、分类、搜索、详情、咨询入口） | 公开 |
| `/login` | 登录（可带 `redirect` 查询参数） | 公开，已登录会跳走 |
| `/register` | 注册 | 公开，已登录会跳走 |
| `/advisor` | 智能顾问 / 咨询记录 | 需要登录 |
| `/apply` | 投保意向单（可选 `product_id`） | 需要登录 |
| `*` | 404 | 公开 |

## 登录 / 注册（前端部分）

- 登录：用户名或邮箱 + 密码。提交前校验必填，后端失败原地显示 `code/message`；错误凭证不触发全局退出事件。
- 注册：用户名、邮箱、称呼（选填）、密码、确认密码。字段级校验与后端一致；实时密码强度条和 4 项密码要求；重复用户名/邮箱会定位到对应字段。
- 加载状态：按钮禁用并显示 spinner；请求期间避免重复提交。
- 登录态：`localStorage` 键 `anxinbao.auth.v1` 保存 `{ token, user }`。刷新页面时调用 `GET /api/v1/auth/me` 校验；401 时清除并跳转登录页；网络异常时保留缓存登录态，避免误登出。
- 请求携带：业务请求同时带 `Authorization: Bearer <token>` 与既有接口约定的 `x-user-id` 请求头。
- 路由守卫：未登录访问 `/advisor`、`/apply` 时跳到 `/login?redirect=<原内部路径>`；登录/注册成功后回到该路径；仅接受以 `/` 开头的站内地址，避免开放重定向。
- 退出登录：调用 `POST /api/v1/auth/logout` 撤销当前 token，再清除本地凭证；即使服务端不可达也能完成本地退出。
- 跨标签页：监听 `storage` 事件同步登录/退出；任意业务请求 401 会触发全局会话失效。

## 本地启动

### 后端（只启动已有项目）

```powershell
cd D:\PythonProject\hm-insurance\agent-service
.\.venv\Scripts\python.exe -m app.main
```

服务地址 `http://127.0.0.1:8001`。在 Windows 上请用 `python -m app.main`，入口已按项目原设置使用 `SelectorEventLoop`；直接敲 `uvicorn app.main:app` 在 Windows 默认 Proactor 事件循环下会与 psycopg 异步连接池冲突。

### 新前端

```powershell
cd D:\PythonProject\hm-insurance\frontend-new
npm install
npm run dev        # http://127.0.0.1:5174，/api 代理到 127.0.0.1:8001
# 或
npm run build
npm run preview    # http://127.0.0.1:4174，同样代理 /api
```

- `npm run typecheck`：TypeScript 检查。
- `npm run build`：类型检查 + 产物构建到 `dist/`。
- 开发/预览代理可通过 `VITE_BACKEND_HOST`、`VITE_BACKEND_PORT` 覆盖（见 `.env.example`）。
- 跨域独立部署时可设 `VITE_API_BASE=https://your-api.example.com/api/v1`；默认同源 `/api/v1`。
- 生产容器入口：`Dockerfile` + `nginx.conf`（保留 SSE 所需的 `proxy_buffering off`，`/` 回退到 `index.html`）。

### 演示账号

数据库中原有的 `demo` 用户 `password_hash` 是一段不能用任何密码登录的占位字符串。已通过本次新增的运维脚本把这一条记录重置为 Argon2id 摘要：

```text
用户名：demo
密码：  demo123456
```

该账号名下有项目原有的 12 条咨询记录。该密码仅用于本地演示，正式环境请重置或停用：

```powershell
cd agent-service
.\.venv\Scripts\python.exe -m app.modules.auth.manage reset-password <用户名> <新密码>
```

## 后端登录注册 API

全部位于 `/api/v1/auth`，标签「登录注册」，请求/响应 JSON 均为 UTF-8。

### `POST /api/v1/auth/register` → 201

```json
{
  "username": "lin_zhixia",
  "email": "lin@example.com",
  "password": "Qa123456!",
  "display_name": "林知夏"
}
```

成功后直接登录，返回：

```json
{
  "access_token": "<JWT>",
  "token_type": "bearer",
  "expires_in": 604800,
  "user": {
    "id": 2,
    "username": "lin_zhixia",
    "email": "lin@example.com",
    "display_name": "林知夏",
    "status": "active",
    "created_at": "2026-12-26T07:23:06.455258Z"
  }
}
```

### `POST /api/v1/auth/login` → 200

```json
{ "account": "lin@example.com", "password": "Qa123456!" }
```

`account` 可以是用户名或邮箱，不区分大小写。为了兼容常用调用方，也接受 `username` / `email` / `identifier` 作为 `account` 的别名。响应同注册。

### `GET /api/v1/auth/me` → 200

请求头 `Authorization: Bearer <access_token>`；返回 `UserResponse`（不含任何密码字段）。

### `POST /api/v1/auth/logout` → 200

请求头同上；返回 `{ "message": "已退出登录" }`，并将当前令牌的 `jti` 放入进程内黑名单。

### 校验与错误

- 用户名：3–30 位，以字母或中文开头，可含字母、数字、下划线、中文；保存与登录均忽略大小写。
- 邮箱：合法邮箱格式，最长 160 位，小写保存；与用户名均做唯一性查重。
- 密码：8–64 位，同时含字母和数字，不含空格。登录时不回显任何具体字段原因，统一提示「用户名或密码错误」。
- 称呼：选填，最多 50 个字；不填时默认使用用户名。
- 注册成功前后端都重新校验；并发注册由数据库 `users_username_key` / `users_email_key` 唯一约束兜底并翻译成 409 提示。

错误响应采用项目既有 `ApplicationError` 结构：

```json
{ "code": "USERNAME_ALREADY_EXISTS", "message": "该用户名已被注册，换一个试试" }
```

| HTTP | code | 场景 |
| --- | --- | --- |
| 422 | FastAPI `detail` 数组（前端映射为 `VALIDATION_ERROR`） | 字段校验失败，`detail[0].msg` 为中文校验信息 |
| 401 | `INVALID_CREDENTIALS` | 用户名/邮箱或密码错误 |
| 401 | `UNAUTHORIZED` | 缺少、伪造、过期或已退出的 token |
| 401 | `TOKEN_EXPIRED` | token 过期（默认 7 天） |
| 403 | `USER_DISABLED` | 账号 `status != active` |
| 409 | `USERNAME_ALREADY_EXISTS` / `EMAIL_ALREADY_EXISTS` | 用户名 / 邮箱已被注册 |

### 登录态与安全实现

- 密码使用 `pwdlib` 推荐的 **Argon2id** 哈希后存入 `users.password_hash`，数据库与接口都不保留明文/可逆密码。验证不存在的账号时也执行一次同成本假校验，减少按响应耗时枚举账号。
- 访问令牌为 **HS256 JWT**，载荷含 `sub`（用户 id）、`username`、`type=access`、`jti`、`iat`、`exp`；签名密钥与有效期来自 `JWT_SECRET_KEY`、`JWT_ALGORITHM`、`JWT_EXPIRE_MINUTES`。密钥至少 32 位，已在 `config.py` 中禁止打印。
- `GET /auth/me` 每次重新查用户与 `status`，因此用户停用会立即失效。
- 退出登录的黑名单为单进程内存实现，重启后清空；多实例/生产部署建议换成 Redis 黑名单 + 刷新令牌轮换。
- 既有业务接口原样保留：会话与对话接口继续用请求头 `x-user-id` 识别用户。新前端只从已校验的登录用户信息写入这个头；本次没有改动任何业务接口的鉴权逻辑（见「已知边界」）。
- 没有新增密码找回接口；登录页显示「忘记密码请联系平台管理员协助重置」，管理员可用上面的运维命令重置。

## 投保意向页的适配说明

原前端 `ApplicationPage.tsx` 的 5 步投保演示会调用 `/api/v1/insurance-plans/{plan_id}/items/{item_id}/insured`。但当前 `agent-service` 并没有注册 `insurance-plans` 路由（只在数据库里有旧表）。按「优先适配现有后端，不改无关接口」的要求，新前端把该页面做成一份**只保存在本机浏览器**的投保意向单：

1. 从 `/api/v1/products` 读取真实产品，确认想了解的产品；
2. 记录被保险人关系、年龄、预算、基本医保情况；
3. 做 3 个初步健康梳理问题（不构成核保结论）；
4. 核对意向；
5. 把意向整理成文字，打开 `/advisor` 并预填输入框，由用户确认后再发送。

草稿保存在 `localStorage` 的 `anxinbao.apply.v1.<产品id>`，不会上传，不会发起支付或声称承保成功。原投保险种的正式投保、支付与保单状态更新仍需后端补齐 `insurance-plans` 相关接口后再接入。

## 后端改动文件

### 新增（全部在 `agent-service/app/modules/auth/`）

| 文件 | 内容 |
| --- | --- |
| `models.py` | `User` ORM 模型，映射既有 `users` 表（未新建/修改表结构） |
| `schemas.py` | 注册/登录请求、用户响应与字段级中文校验 |
| `security.py` | Argon2id 密码摘要、HS256 JWT 签发/解析、jti 退出黑名单 |
| `repository.py` | 按 id、用户名、邮箱、账号（用户名或邮箱）查询用户 |
| `service.py` | 注册查重与并发兜底、登录认证、token 对应用户校验 |
| `dependencies.py` | `Authorization: Bearer` 依赖与 `get_current_user` |
| `router.py` | 四个认证端点 |
| `manage.py` | 运维命令：重置指定用户密码（不随应用启动自动执行） |

### 修改（认证相关 + 对话流输出修复）

| 文件 | 改动 |
| --- | --- |
| `agent-service/app/core/config.py` | 把原空壳 `JWTSettings` 补成 `JWT_SECRET_KEY / JWT_ALGORITHM / JWT_EXPIRE_MINUTES` 配置（`secret_key` 设 `repr=False`） |
| `agent-service/app/modules/auth/exceptions.py` | 追加注册/登录/令牌/账号停用相关业务异常；原有 `ChatThreadNotFoundError` 原样保留 |
| `agent-service/app/main.py` | 只追加 `auth_router` 的 import 与 `app.include_router(auth_router)` |
| `agent-service/.env` | 只在文件末尾追加 3 行 JWT 配置，不改原有任何一行 |
| `agent-service/app/modules/chat/service.py` | 修复普通提问没有输出：原实现只消费 v3 的 `stream.messages`，子图（闲聊 Agent）里模型生成的回复不在该投影中。现改用 `astream(stream_mode="messages", subgraphs=True, version="v2")` 收集主图与子图的 AI 文本增量，并过滤 `route` 节点的意图识别模型分片。接口路径和 SSE 事件格式不变 |

### 未改动的部分

- 原 `frontend/`：所有文件（包括源码、配置、依赖锁、构建产物）逐文件 SHA-256 对比无变化。
- 除上表 `chat/service.py` 的 SSE 输出修复外，产品、会话管理、Agent、RAG、数据库连接池、`checkpointer`、业务表结构均未改动。
- `agent-service/app/modules/auth/__init__.py` 保持为空文件。
- 没有新增第三方 Python 依赖（`pwdlib[argon2]`、`pyjwt` 原本已在 `pyproject.toml` / `uv.lock` 中）。

## 数据库

- 复用现有 `users` 表（`id bigint`、`username varchar(80)`、`email varchar(160)`、`password_hash varchar(255)`、`display_name varchar(100) null`、`status varchar(30) default 'active'`、`created_at`、`updated_at`），**没有执行任何 DDL / 结构变更**。
- 将 `demo` 用户的原占位 `password_hash`（`$2a$12$demo.password.hash.placeholder`）更新为 `demo123456` 的 Argon2id 摘要。
- QA 期间创建的临时用户（`qa_*`、`qa_dbg_*`）、所属 `chat_threads` 及对应 LangGraph checkpoint 行已清理；原有 `demo` 用户与其 12 条会话保留，用户自己注册的账号与会话未改动。

## 验证

详细记录见 [`docs/QA-REPORT.md`](docs/QA-REPORT.md)，截图见 [`docs/screenshots/`](docs/screenshots/)。

- `npx tsc -b` 通过；`npm run build` 通过（Vite 6.4.6，产物 `dist/`）。
- 后端在真实 PostgreSQL 上通过注册、登录、`/me`、错误凭证、重复用户名/邮箱、退出后旧 token 失效等 HTTP 场景测试。
- Playwright 驱动 Microsoft Edge 对生产构建的 `vite preview` 完成真实浏览器流程：注册 → 自动登录 → 守卫跳转 → 顾问对话（SSE）→ 刷新保持 → 重命名 → 删除 → 退出 → 重新登录 → 投保意向草稿恢复 → 带入顾问输入框。
- 1440×900 与 390×844：页面横向溢出为 0；最终截屏脚本期间 console error / pageerror 为 0。

## 已知边界

1. **业务接口仍未校验 JWT**：为了不改「与登录注册无关」的接口，`chat-threads`、`chat` 仍只认 `x-user-id`。新前端始终从已校验的会话用户信息写入该头；但若要在不可信网络中防伪造，需要后续把统一认证依赖接入业务路由——那会改动业务接口行为，超出本次约束，故未做。
2. 后端智能顾问的 `recommendation_plan` / `claim` 工作流仍是原有占位节点（会返回「暂未接入」），不在本次任务内。新前端完整支持其流式输出、错误与中断行为，未修改 Agent 逻辑。
3. 未实现忘记密码/短信验证码/第三方登录；登录页已如实提示联系管理员。
4. 退出黑名单为单进程内存；服务重启后旧 token 在到期前仍有理论上可用性，生产请改为持久化黑名单或短时效 + 刷新令牌。
5. 没有把“演示账号”显示在界面上，避免把本地演示口令暴露到正式页面；账号信息见本 README。

## 新前端文件结构

```text
frontend-new/
├─ .env.example
├─ .gitignore
├─ Dockerfile
├─ nginx.conf
├─ index.html
├─ package.json
├─ package-lock.json
├─ tsconfig.json
├─ vite.config.ts
├─ README.md
├─ public/
│  └─ favicon.svg
├─ docs/
│  ├─ QA-REPORT.md
│  └─ screenshots/                 # 最终浏览器截图 16 张
└─ src/
   ├─ main.tsx
   ├─ App.tsx                      # 路由 + 守卫 + 滚动管理
   ├─ types/index.ts
   ├─ context/
   │  ├─ AuthContext.tsx           # 登录态、/me 恢复、跨标签页同步
   │  └─ ToastContext.tsx
   ├─ hooks/usePageTitle.ts
   ├─ lib/
   │  ├─ api.ts                    # 认证/产品/会话/SSE 请求与错误处理
   │  ├─ session.ts                # localStorage 会话
   │  ├─ validators.ts             # 与后端一致的字段校验、安全 redirect
   │  ├─ format.ts                 # 险种、金额、时间格式化
   │  ├─ additional-info.ts        # SSE additional_info 归一化
   │  └─ apply-draft.ts            # 本地投保意向草稿
   ├─ components/
   │  ├─ Brand.tsx
   │  ├─ SiteHeader.tsx
   │  ├─ SiteFooter.tsx
   │  ├─ AuthFrame.tsx
   │  ├─ FormField.tsx
   │  ├─ CoverageDial.tsx           # 可交互「保障年轮」
   │  ├─ ProductRow.tsx
   │  ├─ ProductDialog.tsx
   │  ├─ Dialog.tsx
   │  ├─ Feedback.tsx
   │  └─ advisor/
   │     ├─ ThreadSidebar.tsx
   │     └─ MessageContent.tsx      # Markdown + 来源/产品/保单附加卡
   ├─ pages/
   │  ├─ HomePage.tsx
   │  ├─ LoginPage.tsx
   │  ├─ RegisterPage.tsx
   │  ├─ AdvisorPage.tsx
   │  ├─ ApplyPage.tsx
   │  └─ NotFoundPage.tsx
   └─ styles/
      ├─ tokens.css
      ├─ base.css
      ├─ site.css
      ├─ home.css
      ├─ auth.css
      ├─ advisor.css
      ├─ apply.css
      └─ dialogs.css
```

> `node_modules/` 与 `dist/` 为安装/构建产物，未列入上述源码结构；`docs/screenshots/` 为验证证据。
