import re
from datetime import datetime

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator


USERNAME_PATTERN = re.compile(r"^[a-z\u4e00-\u9fff][a-z0-9_\u4e00-\u9fff]{2,29}$")
EMAIL_PATTERN = re.compile(r"^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$")


class RegisterRequest(BaseModel):
    """注册请求"""

    username: str
    email: str
    password: str
    display_name: str | None = None

    @field_validator("username", mode="before")
    @classmethod
    def validate_username(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("请输入用户名")
        username = value.strip().lower()
        if not USERNAME_PATTERN.fullmatch(username):
            raise ValueError(
                "用户名需为 3–30 位字母、数字、下划线或中文，且以字母或中文开头"
            )
        return username

    @field_validator("email", mode="before")
    @classmethod
    def validate_email(cls, value: object) -> str:
        if not isinstance(value, str):
            raise ValueError("请输入邮箱")
        email = value.strip().lower()
        if len(email) > 160 or not EMAIL_PATTERN.fullmatch(email):
            raise ValueError("请输入有效的邮箱地址")
        return email

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if not 8 <= len(value) <= 64:
            raise ValueError("密码长度需为 8–64 位")
        if any(char.isspace() for char in value):
            raise ValueError("密码不能包含空格")
        if not any(char.isalpha() for char in value) or not any(
            char.isdigit() for char in value
        ):
            raise ValueError("密码需同时包含字母和数字")
        return value

    @field_validator("display_name", mode="before")
    @classmethod
    def normalize_display_name(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("称呼格式不正确")
        display_name = value.strip()
        if not display_name:
            return None
        if len(display_name) > 50:
            raise ValueError("称呼最多 50 个字")
        return display_name


class LoginRequest(BaseModel):
    """登录请求，account 可以是用户名或邮箱"""

    account: str = Field(
        validation_alias=AliasChoices("account", "username", "email", "identifier"),
    )
    password: str = Field(min_length=1, max_length=128)

    @field_validator("account", mode="before")
    @classmethod
    def normalize_account(cls, value: object) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("请输入用户名或邮箱")
        return value.strip()


class UserResponse(BaseModel):
    """对外返回的用户信息（绝不包含密码字段）"""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    display_name: str | None
    status: str = "active"
    created_at: datetime | None = None


class AuthResponse(BaseModel):
    """注册 / 登录成功后的凭证与用户信息"""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserResponse


class MessageResponse(BaseModel):
    """通用消息响应"""

    message: str
