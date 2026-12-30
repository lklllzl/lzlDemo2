from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.infra.database import get_session
from .exceptions import UnauthorizedError, UserDisabledError
from .models import User
from .security import decode_access_token, is_token_revoked
from .service import AuthService


bearer_scheme = HTTPBearer(auto_error=False)


def get_auth_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> AuthService:
    return AuthService(session)


def get_token_payload(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
) -> dict:
    """解析 Authorization: Bearer <token>，并校验签名、过期时间与黑名单"""
    if (
        credentials is None
        or credentials.scheme.lower() != "bearer"
        or not credentials.credentials
    ):
        raise UnauthorizedError
    payload = decode_access_token(credentials.credentials)
    if is_token_revoked(str(payload["jti"])):
        raise UnauthorizedError
    return payload


async def get_current_user(
    payload: Annotated[dict, Depends(get_token_payload)],
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> User:
    user = await service.get_user_by_id(int(payload["sub"]))
    if user is None:
        raise UnauthorizedError
    if user.status != "active":
        raise UserDisabledError
    return user
