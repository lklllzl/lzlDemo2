from langchain_milvus import Milvus
from pymilvus import Function, FunctionType

from app.infra.database import AsyncSessionFactory
from app.rag.models import ParentChunk
from app.rag.repository import ParentChunkRepository
from app.core.logging import get_logger
logger = get_logger(__name__)


def create_reranker(query: str) -> Function:
    """milvus的reranker function，这里采用ali的重排模型"""
    return Function(
        name="dashscope_semantic_ranker",       # 这个函数的名字，自己取
        input_field_names=["text"],             # 拿集合里哪个字段给重排模型（就是文档文本）
        function_type=FunctionType.RERANK,     # 类型：重排
        params={
            "reranker": "model",                # 代表使用外部模型做重排，不是内置算法
            "provider": "ali",                  # 服务商：阿里云 DashScope
            "model_name": "gte-rerank-v2",      # 重排模型：通义 gte-rerank-v2
            "queries": [query],                 # 用户查询问句，传给重排模型
            "max_client_batch_size": 5,        # 单次批量最多处理多少条候选
        },
    )


class ParentChunkRetriever:

    def __init__(self, vector_store: Milvus):
        self.vector_store = vector_store
        logger.info("RAG Retriever 初始化完成✅️")

    async def retrieve(self, query: str, k: int, product_id: int) -> list[ParentChunk]:
        # 1.在指定产品内混合检索并重排，得到子块
        child_chunks = await self.vector_store.asimilarity_search(
            query=query,
            k=k,  # ✅ 最终想要返回多少条
            fetch_k=10,  # ✅ 先从库里粗召回 10 条候选（重排的原料池）
            expr=f"product_id == {product_id}",  # ✅ 过滤表达式：只取该产品的数据，隔离不同产品文档
            reranker=create_reranker(query),  # ✅ 传入刚才那个阿里 DashScope 重排函数
        )

        # 2.提取parent_id，并按照召回顺序去重
        parent_ids = list(
            dict.fromkeys(  # 用dict.fromkeys对parent_id滤重
                child.metadata["parent_id"] for child in child_chunks
            )
        )
        if not parent_ids:
            return []

        # 3.根据parent_id批量查询父块
        async with AsyncSessionFactory() as session:
            repository = ParentChunkRepository(session)
            parent_chunks = await repository.list_by_ids(parent_ids)

        # 4.按照子块召回顺序组装父文档

        # 4.1.先组装dict[parent_id, parent_chunk]
        parent_chunk_map = {
            str(parent.id): parent
            for parent in parent_chunks
        }
        # 4.2.按照召回的parent_ids顺序遍历，再到dict中拿到parent
        return [
            parent_chunk_map[parent_id]  # 推导式的结果
            for parent_id in parent_ids  # 推导式数据来源
        ]