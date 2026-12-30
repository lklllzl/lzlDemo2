from fastapi.concurrency import run_in_threadpool
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from .exceptions import (
    EmailAlreadyExistsError,
    InvalidCredentialsError,
    UnauthorizedError,
    UserDisabledError,
    UsernameAlreadyExistsError,
)
from .models import User
from .repository import UserRepository
from .schemas import RegisterRequest
from .security import (
    DUMMY_PASSWORD_HASH,
    create_access_token,
    decode_access_token,
    hash_password,
    is_token_revoked,
    verify_password,
)


class AuthService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repository = UserRepository(session)

    async def register(self, payload: RegisterRequest) -> User:
        """校验查重 → 加密密码 → 落库，返回新用户"""
        if await self.repository.find_by_username(payload.username):
            raise UsernameAlreadyExistsError
        if await self.repository.find_by_email(payload.email):
            raise EmailAlreadyExistsError

        password_hash = await run_in_threadpool(hash_password, payload.password)
        user = User(
            username=payload.username,
            email=payload.email,
            password_hash=password_hash,
            display_name=payload.display_name or payload.username,
            status="active",
        )
        self.repository.add(user)
        try:
            await self.session.commit()
        except IntegrityError as exc:
            # 并发注册时由数据库唯一约束兜底，再把冲突翻译成友好提示
            await self.session.rollback()
            if await self.repository.find_by_username(payload.username):
                raise UsernameAlreadyExistsError from exc
            if await self.repository.find_by_email(payload.email):
                raise EmailAlreadyExistsError from exc
            raise
        await self.session.refresh(user)
        return user

    async def authenticate(self, account: str, password: str) -> User:
        """校验登录凭证；不区分用户名/邮箱大小写"""
        user = await self.repository.find_by_account(account)
        if user is None:
            await run_in_threadpool(verify_password, password, DUMMY_PASSWORD_HASH)
            raise InvalidCredentialsError

        password_ok = await run_in_threadpool(
            verify_password,
            password,
            user.password_hash,
        )
        if not password_ok:
            raise InvalidCredentialsError
        if user.status != "active":
            raise UserDisabledError
        return user

    async def get_user_by_id(self, user_id: int) -> User | None:
        return await self.repository.find_by_id(user_id)

    async def get_user_by_token(self, token: str) -> User:
        """校验访问令牌并返回当前用户"""
        payload = decode_access_token(token)
        if is_token_revoked(str(payload["jti"])):
            raise UnauthorizedError
        user = await self.repository.find_by_id(int(payload["sub"]))
        if user is None:
            raise UnauthorizedError
        if user.status != "active":
            raise UserDisabledError
        return user

    @staticmethod
    def issue_credentials(user: User) -> tuple[str, int]:
        return create_access_token(user.id, user.username)
