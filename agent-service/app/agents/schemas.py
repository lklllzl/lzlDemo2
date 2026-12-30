from dataclasses import dataclass
from typing import Annotated, Any, Literal

from langgraph.graph import MessagesState
from pydantic import BaseModel, Field

# 路由意图常量
Intent = Literal[
    "chitchat",
    "recommendation_plan",
    "claim",
    "human_handoff",
    "fallback",
]


class RouteResult(BaseModel):
    """意图识别结果"""

    intent: Intent = Field(description="本轮消息应该进入的工作流")
    reason: str = Field(description="判断该意图的理由")


class InsuranceAgentContext(BaseModel):
    """主Graph的运行上下文，随对话请求传入"""

    user_id: int = Field(description="当前登录用户ID")


# 单条AI消息的引用信息：{"ref-001": {"content": "", "section_path": [...]}}
AdditionalInfo = dict[str, Any]


def merge_additional_info(
    left: dict[str, AdditionalInfo],
    right: dict[str, AdditionalInfo],
) -> dict[str, AdditionalInfo]:
    """按照AI消息id合并引用信息"""

    if not left:
        return right
    if not right:
        return left
    return {**left, **right}


class InsuranceAgentState(MessagesState):
    """保险顾问主Graph状态"""

    previous_workflow: Intent
    active_workflow: Intent
    # 记录每条AI消息（key是消息id）用到的条款引用，供刷新页面后恢复引用展示
    additional_info: Annotated[
        dict[str, AdditionalInfo],
        merge_additional_info,
    ]
