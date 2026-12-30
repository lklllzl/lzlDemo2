"""构建知识库：遍历所有在售产品，逐个调用 RAGPipeline 写入 Milvus + PostgreSQL

用法：python build_knowledge_base.py
"""

import asyncio
import sys

from app.infra.database import AsyncSessionFactory
from app.modules.product.service import ProductService


async def build_knowledge_base() -> None:
    # 在事件循环内导入，避免Milvus客户端在循环外创建
    from app.rag import close_rag, pipeline

    # 1.查询所有在售产品
    async with AsyncSessionFactory() as session:
        products = await ProductService(session).list_products()
    print(f"共 {len(products)} 个产品待入库")

    # 2.逐个产品入库，单个产品失败不影响后面的产品
    for product in products:
        print(f"开始处理：id={product.id} {product.name} ...")
        try:
            await pipeline.ingest(product)
            print(f"[成功] id={product.id} {product.name}")
        except Exception as exc:
            print(f"[失败] id={product.id} {product.name} -> {type(exc).__name__}: {exc}")

    # 3.释放资源
    close_rag()
    from app.infra.database import close_database
    await close_database()
    print("全部处理结束")


if __name__ == "__main__":
    # Windows下asyncpg需要Selector事件循环，与服务启动保持一致
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(build_knowledge_base())
