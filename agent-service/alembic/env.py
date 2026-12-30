"""Alembic 迁移环境配置。

- 连接信息统一从 app.core.config 的 settings 读取（即 .env），不在 alembic.ini 里写死账号密码
- target_metadata 指向 app.common.models.Base.metadata
- 支持离线模式（--sql）生成纯 SQL，无需连接数据库
"""

import asyncio
import importlib.util
from logging.config import fileConfig
from pathlib import Path

from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from alembic import context

from app.common.models import Base
from app.core.config import APP_ROOT, settings

# 必须显式导入所有模型模块，autogenerate 才能看到完整的表结构
from app.modules.auth import models as auth_models  # noqa: F401
from app.modules.chat_thread import models as chat_thread_models  # noqa: F401
from app.modules.insurance_plan import models as insurance_plan_models  # noqa: F401
from app.modules.product import models as product_models  # noqa: F401


def _load_module_by_path(module_name: str, file_path: Path):
    """按文件路径加载模型模块。

    app/rag/__init__.py 在导入时就会连接 Milvus 并初始化 Ollama 向量模型，
    直接 `import app.rag.models` 会连带执行它，导致执行迁移必须先启动 Milvus。
    这里只加载 models.py 本身，迁移因此只依赖 PostgreSQL。
    """
    spec = importlib.util.spec_from_file_location(module_name, file_path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


_load_module_by_path("_alembic_rag_models", APP_ROOT / "app" / "rag" / "models.py")

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

# 数据库中由 LangGraph 的 AsyncPostgresSaver.setup() 自动创建的表，
# 不属于本项目模型，迁移时不要尝试删除它们
LANGGRAPH_TABLES = {
    "checkpoint_migrations",
    "checkpoints",
    "checkpoint_blobs",
    "checkpoint_writes",
}


def get_url() -> str:
    """取异步连接串；同时把 % 转义，避免 configparser 插值报错。"""
    return settings.db.url.replace("%", "%%")


def include_object(object_, name, type_, reflected, compare_to):
    """过滤掉非本项目管理的表（LangGraph checkpoint 表）。"""
    if type_ == "table" and name in LANGGRAPH_TABLES:
        return False
    return True


def run_migrations_offline() -> None:
    """离线模式：只输出 SQL，不连接数据库。"""
    context.configure(
        url=get_url().replace("%%", "%"),
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_server_default=True,
        include_object=include_object,
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_server_default=True,
        include_object=include_object,
    )

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    connectable = async_engine_from_config(
        {"sqlalchemy.url": get_url()},
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
