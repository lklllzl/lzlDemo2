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
├── alembic/
│   ├── env.py             # 迁移环境（从 .env 读连接信息，target_metadata = Base.metadata）
│   └── versions/          # 迁移脚本
├── data/raw/
│   ├── kb/                # 保险条款 PDF（知识库的数据源）
│   └── rate_tables/       # 费率表 PDF（资料留存）
├── notebooks/             # 学习与验证笔记（Day03 ~ Day10，含 RAG、Milvus、LangGraph）
├── build_knowledge_base.py# 批量构建知识库脚本
├── seed.py                # 写入示例产品与演示账号
├── docker-compose.yml     # 本地 PostgreSQL + Milvus 编排
├── alembic.ini            # Alembic 配置（连接串不写在这里）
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

4. **启动依赖服务**（已装 Docker 的话最快；没有 Docker 可自行准备 PostgreSQL 与 Milvus）：

   ```powershell
   docker compose up -d
   docker compose ps          # 等 postgres 与 milvus 变为 healthy
   ```

   使用本编排时，`.env` 里的 `DB_HOST`、`MILVUS_HOST` 要填 `127.0.0.1`。

5. **建表并写入示例数据**：

   ```powershell
   uv run alembic upgrade head
   uv run python seed.py --username admin --password Admin123
   ```

6. **构建知识库**（依赖上一步写入的产品数据）：

   ```powershell
   uv run python build_knowledge_base.py
   ```

7. **启动服务**：

   ```powershell
   uv run python -m app.main
   # 或： uv run uvicorn app.main:app --host 0.0.0.0 --port 8001
   ```

   健康检查：`GET http://127.0.0.1:8001/health` → `{"status":"ok"}`；
   接口文档：`http://127.0.0.1:8001/docs`。

## 数据库结构管理（Alembic）

表结构由 Alembic 迁移维护，连接信息从 `.env` 读取（不在 `alembic.ini` 里写账号密码），因此**迁移只需要 PostgreSQL，不需要启动 Milvus**。

```powershell
uv run alembic upgrade head              # 建表 / 升级到最新版本
uv run alembic current                   # 查看当前数据库版本
uv run alembic revision --autogenerate -m "add_xxx"   # 改完模型后生成增量迁移
uv run alembic downgrade -1              # 回退一个版本
uv run alembic upgrade head --sql        # 离线模式：只输出 SQL，不连库（便于评审与手工执行）
```

当前包含 6 张业务表：`products`、`users`、`chat_threads`、`insurance_plans`、`insurance_plan_items`、`parent_chunks`。LangGraph 的 checkpoint 相关表由 `AsyncPostgresSaver.setup()` 在服务启动时自动创建，迁移脚本不会触碰它们（`alembic/env.py` 中已按表名过滤）。

## 数据准备（重要）

- **示例数据**：`seed.py` 会写入 3 个示例产品（条款文件名与 `data/raw/kb` 下真实 PDF 对应），按 `clause_name` 幂等，重复执行只会跳过。加 `--username/--password` 可同时创建一个演示登录账号。
- **知识库数据源**：`data/raw/kb/*.pdf`。`products.clause_name` 必须与文件名**完全一致**（含扩展名），否则解析会找不到文件。
- **解析不落盘**：MinerU 在入库时实时解析 PDF，中间 Markdown 不保存到磁盘，所以仓库里没有 `data/processed` 之类的目录是正常的。
- **已有账号改密码**：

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
| 启动依赖服务 | `docker compose up -d` |
| 建表/升级表结构 | `uv run alembic upgrade head` |
| 写入示例数据 | `uv run python seed.py --username admin --password Admin123` |
| 启动服务 | `uv run python -m app.main` |
| 构建知识库 | `uv run python build_knowledge_base.py` |
| 重置登录密码 | `uv run python -m app.modules.auth.manage reset-password <用户名> <新密码>` |

## 说明与限制

- `data/raw/rate_tables` 中的费率表目前仅作资料留存，代码只解析 `data/raw/kb` 下的条款 PDF。
- Windows 下 asyncpg 需要 Selector 事件循环，服务入口与构建脚本已分别处理，请从这两个入口启动而不要自行改造事件循环。
- `.env`、`.venv/`、IDE 与缓存目录未纳入版本管理，克隆后需要按上文重新生成。
- `app/rag/__init__.py` 在模块导入时就会连接 Milvus 并初始化 Ollama 向量模型，因此**首次启动服务前必须先让 Milvus 可用**；`alembic/env.py` 已单独按文件路径加载该模型，故执行迁移不受 Milvus 影响。
- `docker-compose.yml` 中 Milvus 镜像默认 `v2.6.0`，请与 `pyproject.toml` 里的 `pymilvus` 版本匹配，必要时通过 `.env` 的 `MILVUS_IMAGE` 覆盖。
