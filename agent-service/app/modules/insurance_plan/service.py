from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.insurance_plan.models import InsurancePlan, InsurancePlanItem
from app.modules.insurance_plan.schemas import InsurancePlanCreate


class InsurancePlanService:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def create_plan(
        self,
        user_id: int,
        data: InsurancePlanCreate,
    ) -> UUID:
        """保存一份保险推荐方案，返回方案ID"""

        # 1.构建方案对象，方案项一起挂到关系上，flush时一并插入
        plan = InsurancePlan(
            user_id=user_id,
            plan_name=data.plan_name,
            summary=data.summary,
            insured_profile=data.insured_profile,
            annual_premium_budget=data.annual_premium_budget,
            status="uninsured",
            items=[
                InsurancePlanItem(
                    product_id=item.product_id,
                    priority=item.priority,
                    recommendation_reason=item.recommendation_reason,
                    annual_premium_budget=item.annual_premium_budget,
                    status="uninsured",
                )
                for item in data.items
            ],
        )

        # 2.写入数据库
        self.session.add(plan)
        await self.session.flush()
        return plan.id

    async def list_products_by_ids(
        self,
        product_ids: list[int],
    ) -> dict[int, dict[str, str | Decimal | None]]:
        """查询产品名称和分类，用于把方案展示给用户"""

        if not product_ids:
            return {}

        from app.modules.product.models import Product

        products = await self.session.scalars(
            select(Product).where(Product.id.in_(product_ids))
        )
        return {
            product.id: {
                "product_name": product.name,
                "category": product.category,
            }
            for product in products.all()
        }
