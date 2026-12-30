"""写入示例数据：保险产品（可选：演示登录账号）。

用法（在项目根目录执行）：
    uv run python seed.py                                  # 只写入示例产品
    uv run python seed.py --username admin --password Admin123   # 顺便创建演示账号

脚本按 products.clause_name 幂等：已存在的产品会跳过，不会产生重复记录。
注意：请先执行 `uv run alembic upgrade head` 建表。
"""

import argparse
import asyncio
import sys
from decimal import Decimal

from sqlalchemy import func, select

from app.core.config import APP_ROOT
from app.infra.database import AsyncSessionFactory, close_database
from app.modules.auth.models import User
from app.modules.auth.manage import validate_new_password
from app.modules.auth.security import hash_password
from app.modules.product.models import Product

# 示例产品：clause_name 必须与 data/raw/kb 下的文件名完全一致，否则构建知识库时找不到文件
SAMPLE_PRODUCTS = [
    {
        "name": "众安尊享e生百万医疗险2026版",
        "clause_name": "众安尊享e生百万医疗险2026版条款.pdf",
        "category": "医疗险",
        "insurer": "众安在线财产保险",
        "description": "百万医疗险，覆盖一般医疗、重疾医疗与质子重离子治疗，提供住院垫付服务。",
        "min_premium": Decimal("300.00"),
        "max_premium": Decimal("1200.00"),
        "target_group": "出生满28天至65周岁，身体健康的被保险人",
        "highlights": ["最高600万一般医疗保额", "质子重离子医疗0免赔", "住院费用垫付"],
        "status": "active",
    },
    {
        "name": "太平洋小蜜蜂6号综合意外险",
        "clause_name": "太平洋小蜜蜂6号综合意外险条款.pdf",
        "category": "意外险",
        "insurer": "中国太平洋财产保险",
        "description": "一年期综合意外险，意外医疗0免赔，覆盖交通意外与猝死责任。",
        "min_premium": Decimal("60.00"),
        "max_premium": Decimal("300.00"),
        "target_group": "18至65周岁，从事1-3类职业的人群",
        "highlights": ["意外医疗0免赔", "交通意外额外赔付", "含猝死责任"],
        "status": "active",
    },
    {
        "name": "复星联合优选K重疾险（达尔文12号）",
        "clause_name": "复星联合优选K重疾险(达尔文12号)条款.pdf",
        "category": "重疾险",
        "insurer": "复星联合健康保险",
        "description": "多次赔付型重疾险，重疾分组赔付，轻中症多次赔付，可选癌症二次赔。",
        "min_premium": Decimal("1200.00"),
        "max_premium": Decimal("8000.00"),
        "target_group": "出生满28天至55周岁，追求长期重疾保障的人群",
        "highlights": ["110种重疾分组多次赔", "轻中症多次赔付", "可选癌症二次赔付"],
        "status": "active",
    },
]


async def seed_products() -> int:
    """写入示例产品，返回新增条数。"""
    kb_dir = APP_ROOT / "data" / "raw" / "kb"
    created = 0

    async with AsyncSessionFactory() as session:
        async with session.begin():
            for item in SAMPLE_PRODUCTS:
                exists = await session.scalar(
                    select(Product.id).where(Product.clause_name == item["clause_name"])
                )
                if exists:
                    print(f"[跳过] 已存在：{item['name']} (id={exists})")
                    continue

                if not (kb_dir / item["clause_name"]).exists():
                    print(f"[警告] 条款文件缺失：data/raw/kb/{item['clause_name']}")

                session.add(Product(**item))
                created += 1
                print(f"[新增] {item['name']}")

    return created


async def seed_user(username: str, password: str) -> None:
    """创建演示登录账号（已存在则跳过）。"""
    async with AsyncSessionFactory() as session:
        async with session.begin():
            exists = await session.scalar(
                select(User.id).where(func.lower(User.username) == username.strip().lower())
            )
            if exists:
                print(f"[跳过] 账号已存在：{username}")
                return

            session.add(
                User(
                    username=username,
                    email=f"{username}@example.com",
                    password_hash=hash_password(password),
                    display_name=username,
                    status="active",
                )
            )
            print(f"[新增] 登录账号：{username}")


async def main(username: str | None, password: str | None) -> None:
    try:
        created = await seed_products()
        if username and password:
            await seed_user(username, password)
        print(f"完成：新增产品 {created} 条")
    finally:
        await close_database()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="写入安心保示例数据")
    parser.add_argument("--username", help="可选：创建演示登录账号的用户名")
    parser.add_argument("--password", help="可选：演示账号密码（8-64 位，含字母和数字）")
    args = parser.parse_args()

    if bool(args.username) != bool(args.password):
        parser.error("--username 与 --password 需要同时提供")

    if args.password:
        error = validate_new_password(args.password)
        if error:
            parser.error(error)

    # Windows 下 asyncpg 需要 Selector 事件循环，与项目入口保持一致
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

    asyncio.run(main(args.username, args.password))
