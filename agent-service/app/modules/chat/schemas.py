from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, model_validator


class ChatRequest(BaseModel):
    """对话请求：普通对话传message，确认中断结果传decision"""

    thread_id: UUID
    message: str | None = Field(default=None, min_length=1)
    decision: dict[str, Any] | None = Field(
        default=None,
        description="用户对人工确认（interrupt）的选择，例如 {\"action\": \"approve\"}",
    )

    @model_validator(mode="after")
    def check_input(self) -> "ChatRequest":
        if self.message is None and self.decision is None:
            raise ValueError("message和decision至少提供一个")
        return self


class ChatMessageResponse(BaseModel):
    """历史消息"""

    role: Literal["user", "assistant"]
    content: str
    additional_info: dict[str, Any] | None = None


class ChatHistoryResponse(BaseModel):
    """会话历史响应"""

    thread_id: UUID
    messages: list[ChatMessageResponse]
    # 当前会话是否停在人工确认上，刷新页面后前端据此恢复确认框
    interrupt: dict[str, Any] | None = None
