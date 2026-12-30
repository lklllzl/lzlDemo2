from typing import Annotated

from fastapi import APIRouter, Depends, status

from .dependencies import get_auth_service, get_current_user, get_token_payload
from .models import User
from .schemas import (
    AuthResponse,
    LoginRequest,
    MessageResponse,
    RegisterRequest,
    UserResponse,
)
from .security import revoke_token
from .service import AuthService


router = APIRouter(prefix="/api/v1/auth", tags=["登录注册"])


def _auth_response(user: User) -> AuthResponse:
    access_token, expires_in = AuthService.issue_credentials(user)
    return AuthResponse(
        access_token=access_token,
        expires_in=expires_in,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="注册并自动登录",
)
async def register(
    request: RegisterRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthResponse:
    """"校验字段与查重、加密密码后创建账号，并签发登录凭证"""
    user = await service.register(request)
    return _auth_response(user)


@router.post("/login", response_model=AuthResponse, summary="用户名或邮箱登录")
async def login(
    request: LoginRequest,
    service: Annotated[AuthService, Depends(get_auth_service)],
) -> AuthResponse:
    """校验登录凭证，成功后签发 JWT 访问令牌"""
    user = await service.authenticate(request.account, request.password)
    return _auth_response(user)


@router.get("/me", response_model=UserResponse, summary="获取当前登录用户")
async def me(
    current_user: Annotated[User, Depends(get_current_user)],
) -> User:
    """前端刷新页面后用保存的 token 恢复登录态"""
    return current_user


@router.post("/logout", response_model=MessageResponse, summary="退出登录")
async def logout(
    payload: Annotated[dict, Depends(get_token_payload)],
) -> MessageResponse:
    """将当前令牌加入黑名单，客户端同时丢弃本地凭证"""
    revoke_token(str(payload["jti"]), int(payload["exp"]))
    return MessageResponse(message="已退出登录")
