"""登录账号的运维脚本（不属于任何业务接口）。

用法（在 agent-service 目录下执行）：
    python -m app.modules.auth.manage reset-password <用户名> <新密码>
"""

import argparse
import asyncio
import sys

from sqlalchemy import func, select

from app.infra.database import AsyncSessionFactory, close_database
from .models import User
from .security import hash_password


def validate_new_password(password: str) -> str | None:
    if not 8 <= len(password) <= 64:
        return "密码长度需为 8–64 位"
    if any(char.isspace() for char in password):
        return "密码不能包含空格"
    if not any(char.isalpha() for char in password) or not any(
        char.isdigit() for char in password
    ):
        return "密码需同时包含字母和数字"
    return None


async def reset_password(username: str, new_password: str) -> bool:
    error = validate_new_password(new_password)
    if error:
        raise ValueError(error)

    async with AsyncSessionFactory() as session:
        user = await session.scalar(
            select(User).where(func.lower(User.username) == username.strip().lower())
        )
        if user is None:
            return False
        user.password_hash = hash_password(new_password)
        await session.commit()
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="安心保登录账号运维工具")
    subparsers = parser.add_subparsers(dest="command", required=True)
    reset = subparsers.add_parser("reset-password", help="重置指定用户的登录密码")
    reset.add_argument("username", help="用户名（不区分大小写）")
    reset.add_argument("password", help="新密码，8–64 位且同时包含字母和数字")
    args = parser.parse_args()

    async def run() -> bool:
        try:
            return await reset_password(args.username, args.password)
        finally:
            await close_database()

    try:
        found = asyncio.run(run())
    except ValueError as exc:
        print(f"重置失败：{exc}", file=sys.stderr)
        return 2
    if not found:
        print(f"未找到用户：{args.username}", file=sys.stderr)
        return 1
    print(f"已重置用户 {args.username} 的登录密码（仅保存 Argon2 摘要）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
