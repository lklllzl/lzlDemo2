from datetime import datetime, timedelta, timezone
from threading import Lock
from uuid import uuid4

import jwt
from jwt.exceptions import ExpiredSignatureError, InvalidTokenError
from pwdlib import PasswordHash

from app.core.config import settings
from .exceptions import TokenExpiredError, UnauthorizedError


# 使用 pwdlib 推荐的 Argon2 哈希方案，数据库只保存不可逆的密码摘要
_password_hash = PasswordHash.recommended()

# 用户不存在时也执行一次同成本的校验，避免通过响应耗时枚举账号
DUMMY_PASSWORD_HASH = _password_hash.hash("anxinbao-dummy-password")


def hash_password(password: str) -> str:
    """生成 Argon2 密码摘要"""
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """校验明文密码与数据库摘要是否一致；摘要损坏时按校验失败处理"""
    try:
        return _password_hash.verify(password, password_hash)
    except Exception:
        return False


def create_access_token(user_id: int, username: str) -> tuple[str, int]:
    """签发访问令牌，返回 (token, 有效秒数)"""
    expires_in = settings.jwt.expire_minutes * 60
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "username": username,
        "type": "access",
        "jti": uuid4().hex,
        "iat": now,
        "exp": now + timedelta(seconds=expires_in),
    }
    token = jwt.encode(
        payload,
        settings.jwt.secret_key,
        algorithm=settings.jwt.algorithm,
    )
    return token, expires_in


def decode_access_token(token: str) -> dict:
    """校验签名与过期时间，返回载荷；失败时抛出业务异常"""
    try:
        payload = jwt.decode(
            token,
            settings.jwt.secret_key,
            algorithms=[settings.jwt.algorithm],
            options={"require": ["exp", "iat", "sub", "jti"]},
        )
    except ExpiredSignatureError as exc:
        raise TokenExpiredError from exc
    except InvalidTokenError as exc:
        raise UnauthorizedError from exc

    if payload.get("type") != "access" or not str(payload.get("sub", "")).isdigit():
        raise UnauthorizedError
    return payload


# 退出登录后的令牌黑名单（单进程内存实现，重启后清空；多实例部署可替换为 Redis）
_revoked_tokens: dict[str, float] = {}
_revoked_lock = Lock()


def revoke_token(jti: str, expires_at: int) -> None:
    """把令牌的 jti 加入黑名单，直到自然过期"""
    now = datetime.now(timezone.utc).timestamp()
    with _revoked_lock:
        _revoked_tokens[jti] = float(expires_at)
        for key in [key for key, exp in _revoked_tokens.items() if exp <= now]:
            _revoked_tokens.pop(key, None)


def is_token_revoked(jti: str) -> bool:
    """判断令牌是否已退出登录"""
    now = datetime.now(timezone.utc).timestamp()
    with _revoked_lock:
        expires_at = _revoked_tokens.get(jti)
        if expires_at is None:
            return False
        if expires_at <= now:
            _revoked_tokens.pop(jti, None)
            return False
        return True
