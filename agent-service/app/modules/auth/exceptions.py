from app.core.exceptions import ApplicationError


class ChatThreadNotFoundError(ApplicationError):
    """会话不存在或不属于当前用户"""

    status_code = 400
    code = "CHAT_THREAD_NOT_FOUND"
    message = "会话不存在或不属于当前用户"


class UsernameAlreadyExistsError(ApplicationError):
    """注册时用户名已被占用"""

    status_code = 409
    code = "USERNAME_ALREADY_EXISTS"
    message = "该用户名已被注册，换一个试试"


class EmailAlreadyExistsError(ApplicationError):
    """注册时邮箱已被占用"""

    status_code = 409
    code = "EMAIL_ALREADY_EXISTS"
    message = "该邮箱已被注册，可以直接登录"


class InvalidCredentialsError(ApplicationError):
    """用户名/邮箱或密码错误"""

    status_code = 401
    code = "INVALID_CREDENTIALS"
    message = "用户名或密码错误，请重新输入"


class UnauthorizedError(ApplicationError):
    """缺少登录凭证或凭证无效"""

    status_code = 401
    code = "UNAUTHORIZED"
    message = "请先登录后再继续操作"


class TokenExpiredError(ApplicationError):
    """登录凭证已过期"""

    status_code = 401
    code = "TOKEN_EXPIRED"
    message = "登录状态已过期，请重新登录"


class UserDisabledError(ApplicationError):
    """账号已被停用"""

    status_code = 403
    code = "USER_DISABLED"
    message = "该账号已被停用，请联系客服"
