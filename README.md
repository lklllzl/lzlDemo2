# 安心保 · Insurance AI Agent Service

基于 FastAPI + LangGraph 的保险智能顾问后端。核心能力：产品查询、保险方案推荐、理赔咨询、条款 RAG 溯源（答案可回指到条款原文），以及基于 LangGraph Checkpointer 的多轮会话记忆。

## 技术栈

| 类别 | 选型 |
|---|---|
| Web 框架 | FastAPI + Uvicorn |
| 数据访问 | SQLAlchemy 2.0（异步）、asyncpg、psycopg |
| 业务数据库 | PostgreSQL |
| 向量数据库 | Milvus（langchain-milvus / pymilvus） |
| Agent / LLM | LangChain、LangGraph、DeepSeek（OpenAI 兼容协议） |
| 文档解析 | MinerU（PDF → Markdown） |
| 包管理 | uv，Python ≥ 3.14 |

## 目录结构

```
agent-service/
├── app/
│   ├── main.py            # FastAPI 应用、生命周期（建连、Checkpointer、Agent 初始化）
│   ├── agents/            # 意图路由、闲聊、保险顾问、理赔、编排器
│   ├── core/              # 配置（pydantic-settings）、日志（structlog）、异常
│   ├── infra/             # 数据库会话、LangGraph Checkpointer
│   ├── modules/           # auth / product / chat / chat_thread / insurance_plan 分层服务
│   │   └── auth/manage.py # 命令行：重置登录密码
│   └── rag/               # RAG 管线：MinerU 解析 → LLM 规整 → 父/子块切分 → Milvus + PostgreSQL
├── data/raw/
│   ├── kb/                # 保险条款 PDF（知识库的数据源）
│   └── rate_tables/       # 费率表 PDF（资料留存）
├── notebooks/             # 学习与验证笔记（Day03 ~ Day10，含 RAG、Milvus、LangGraph）
├── build_knowledge_base.py# 批量构建知识库脚本
├── .env.example           # 环境变量模板
└── pyproject.toml / uv.lock
```

> 根目录的 `main.py` 是 IDE 自动生成的示例脚本，与项目逻辑无关，可忽略。

## 环境要求

- Python ≥ 3.14，安装 [uv](https://docs.astral.sh/uv/)
- PostgreSQL（业务库；LangGraph 的 checkpoint 也复用同一个实例）
- Milvus 已启动并可访问（默认 `127.0.0.1:19530`）
- DeepSeek API Key（对话模型）
- MinerU Token（条款 PDF 解析，构建知识库时必需）

## 快速开始

1. **获取代码**：`git clone <仓库地址>` 或下载压缩包后解压。

2. **配置环境变量**：复制模板并填入真实值（`.env` 不会被提交，必须自己创建）。

   ```powershell
   Copy-Item .env.example .env      # Windows
   cp .env.example .env             # macOS / Linux
   ```

3. **安装依赖**（默认走清华源，无需额外配置）：

   ```powershell
   uv sync
   ```

4. **准备外部服务**：PostgreSQL 建库（默认库名 `insurance`），Milvus 启动并监听 `MILVUS_PORT`。表结构准备见下一节。

5. **构建知识库**（需要 `products` 表已有产品数据）：

   ```powershell
   uv run python build_knowledge_base.py
   ```

6. **启动服务**：

   ```powershell
   uv run python -m app.main
   # 或： uv run uvicorn app.main:app --host 0.0.0.0 --port 8001
   ```

   健康检查：`GET http://127.0.0.1:8001/health` → `{"status":"ok"}`；
   接口文档：`http://127.0.0.1:8001/docs`。

## 数据准备（重要）

- **知识库数据源**：`data/raw/kb/*.pdf`。`products.clause_name` 必须与文件名**完全一致**（含扩展名），否则解析会找不到文件。
- **解析不落盘**：MinerU 在入库时实时解析 PDF，中间 Markdown 不保存到磁盘，所以仓库里没有 `data/processed` 之类的目录是正常的。
- **建表脚本未随仓库提供**：`products`、`users`、`chat_threads`、`insurance_plans`、`insurance_plan_items`、`parent_chunks` 需自行按 `app/**/models.py` 的定义创建；LangGraph 的 checkpoint 相关表由 `AsyncPostgresSaver.setup()` 在服务启动时自动创建。
- **登录账号**：`users` 中需自行插入账号（密码以 Argon2 摘要存储）。已有账号可用命令行重置密码：

  ```powershell
  uv run python -m app.modules.auth.manage reset-password <用户名> <新密码>
  ```

## .env 配置说明

| 变量 | 必填 | 说明 |
|---|---|---|
| `APP_NAME` | 是 | 应用名，用于日志与文档标题 |
| `APP_DEBUG` / `APP_HOST` / `APP_PORT` | 否 | 调试模式、监听地址与端口，默认 `true` / `127.0.0.1` / `8001` |
| `LOGGING_LEVEL` | 否 | 日志级别，默认 `INFO` |
| `DB_HOST` / `DB_PORT` / `DB_NAME` / `DB_USER` / `DB_PASSWORD` | 否（有默认值） | PostgreSQL 连接信息，可用 `DB_*` 覆盖 |
| `DB_ECHO` / `DB_POOL_SIZE` / `DB_MAX_OVERFLOW` / `DB_POOL_RECYCLE` | 否 | 是否打印 SQL、连接池参数 |
| `DEEPSEEK_API_KEY` | 是 | 大模型密钥 |
| `CHAT_MODEL` | 否 | 对话模型名，按所用服务商支持的名称填写 |
| `MINERU_TOKEN` | 是 | MinerU 解析服务 Token |
| `MILVUS_HOST` / `MILVUS_PORT` | 否 | 向量库地址，默认 `127.0.0.1:19530` |
| `JWT_SECRET_KEY` | 是 | 登录令牌签名密钥，**至少 32 字符** |
| `JWT_ALGORITHM` / `JWT_EXPIRE_MINUTES` | 否 | 算法默认 `HS256`，有效期默认 7 天（1 ~ 43200 分钟） |

`DEEPSEEK_API_KEY`、`MINERU_TOKEN`、`JWT_SECRET_KEY` 没有默认值，缺失会直接启动失败（`ValidationError`）。

## 常用命令

| 目的 | 命令 |
|---|---|
| 安装/同步依赖 | `uv sync` |
| 启动服务 | `uv run python -m app.main` |
| 构建知识库 | `uv run python build_knowledge_base.py` |
| 重置登录密码 | `uv run python -m app.modules.auth.manage reset-password <用户名> <新密码>` |
| 代码检查 | `uv run ruff check .` |

## 说明与限制

- 未提供建表与数据初始化脚本，首次部署需手工准备数据库结构与产品数据。
- `data/raw/rate_tables` 中的费率表目前仅作资料留存，代码只解析 `data/raw/kb` 下的条款 PDF。
- Windows 下 asyncpg 需要 Selector 事件循环，服务入口与构建脚本已分别处理，请从这两个入口启动而不要自行改造事件循环。
- `.env`、`.venv/`、IDE 与缓存目录未纳入版本管理，克隆后需要按上文重新生成。
