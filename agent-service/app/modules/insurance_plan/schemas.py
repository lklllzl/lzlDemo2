from decimal import Decimal
from typing import Any

from pydantic import BaseModel, Field


class InsurancePlanItemCreate(BaseModel):
    """方案中的单个产品"""

    product_id: int = Field(description="保险产品ID")
    priority: int = Field(default=1, description="推荐优先级，1为最优先")
    recommendation_reason: str | None = Field(default=None, description="推荐理由")
    annual_premium_budget: Decimal | None = Field(default=None, description="该项的年度预算")


class InsurancePlanCreate(BaseModel):
    """保险推荐方案"""

    plan_name: str = Field(description="方案名称，例如“程序员全面保障计划”")
    summary: str | None = Field(default=None, description="方案整体说明")
    insured_profile: dict[str, Any] = Field(
        default_factory=dict,
        description="用户画像，例如年龄、职业、预算、既往病史",
    )
    annual_premium_budget: Decimal | None = Field(default=None, description="方案年度总预算")
    items: list[InsurancePlanItemCreate] = Field(description="方案包含的产品列表")
