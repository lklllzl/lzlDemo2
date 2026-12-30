import json
from collections.abc import AsyncIterator
from typing import Any

from fastapi.encoders import jsonable_encoder
from fastapi.sse import ServerSentEvent
from langchain_core.messages import AIMessage, HumanMessage
from langgraph.graph.state import CompiledStateGraph
from langgraph.types import Command
from sqlalchemy.ext.asyncio import AsyncSession

from app.agents.schemas import InsuranceAgentContext
from app.core.logging import get_logger
from app.modules.auth.exceptions import ChatThreadNotFoundError
from app.modules.chat.schemas import ChatRequest
from app.modules.chat_thread.repository import ChatThreadRepository

logger = get_logger(__name__)


class ChatService:
    def __init__(self, session: AsyncSession, agent: CompiledStateGraph):
        self.repository = ChatThreadRepository(session)
        self.agent = agent

    async def chat_stream(
            self,
            user_id: int,
            request: ChatRequest,
    ) -> AsyncIterator[ServerSentEvent]:
        # 1.校验会话是否属于当前用户
        thread = await self.repository.find_owned(
            request.thread_id,
            user_id,
        )
        if thread is None:
            raise ChatThreadNotFoundError

        # 2.准备Agent输入
        config = {"configurable": {"thread_id": str(request.thread_id)}}
        context = InsuranceAgentContext(user_id=user_id)

        # 2.1.用户确认/拒绝方案时，用Command恢复中断的执行
        if request.decision is not None:
            _input: Any = Command(resume=request.decision)
        else:
            _input = {"messages": [HumanMessage(content=request.message or "")]}

        # 2.2.同时读取消息增量和工具推送的custom事件
        sources: dict[str, Any] = {}
        answer_message_id: str | None = None
        stream = self.agent.astream(
            _input,
            config,
            context=context,
            stream_mode=["messages", "custom"],
            subgraphs=True,
        )

        async for _namespace, mode, data in stream:
            # 2.3.消息增量：只把面向用户的AI文本推给前端
            if mode == "messages":
                message_chunk, metadata = data
                if not isinstance(message_chunk, AIMessage):
                    continue
                # 意图识别节点同样调用了模型，但它的结构化输出不是给用户看的回复
                if metadata.get("langgraph_node") == "route":
                    continue
                if message_chunk.id:
                    answer_message_id = message_chunk.id
                text = message_chunk.text
                if text:
                    yield ServerSentEvent(data=str(text), event="message")
                continue

            # 2.4.custom事件：把条款引用片段转成additional_info事件
            if mode == "custom" and isinstance(data, dict):
                if data.get("type") == "additional_info":
                    payload = data.get("data") or {}
                    sources.update(payload)
                    yield ServerSentEvent(
                        data=json.dumps(payload, ensure_ascii=False),
                        event="additional_info",
                    )

        # 3.读取本轮结束后的状态，判断是否停在人工确认上
        snapshot = await self.agent.aget_state(config)
        if snapshot.interrupts:
            payload = jsonable_encoder(snapshot.interrupts[0].value)
            yield ServerSentEvent(
                data=json.dumps(payload, ensure_ascii=False),
                event="interrupt",
            )
        elif sources and answer_message_id:
            # 4.把引用信息与AI消息关联后写入状态，刷新页面后仍能展示引用
            await self.agent.aupdate_state(
                config,
                {"additional_info": {answer_message_id: sources}},
            )

        # 5.返回结束标识
        yield ServerSentEvent(data="[DONE]", event="done")
