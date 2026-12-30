"""理赔咨询子Agent：查询保单、解释条款、说明理赔流程、查询理赔进度。

理赔数据都在业务库（policies / claims 表）中，这里只做只读查询，
写操作（报案、提交材料）仍由承保公司和业务系统负责。
"""

from typing import Any
from uuid import UUID

from langchain.agents import create_agent
from langchain.chat_models import init_chat_model
from langchain.tools import tool
from langgraph.prebuilt import ToolRuntime
from sqlalchemy import text

from app.core.config import settings
from app.core.logging import get_logger
from app.infra.database import AsyncSessionFactory

logger = get_logger(__name__)

SYSTEM_PROMPT = """
你是“安心保”的理赔顾问，负责解答用户关于理赔的问题。

你可以协助：
1. 查询用户名下的保单，说明保单号、承保产品、保单状态、保障期间和保额；
2. 解释保单所属产品的条款，例如等待期、免赔额、保障责任和免责范围；
3. 说明理赔流程、需要的材料和注意事项；
4. 查询历史理赔记录和理赔进度。

要求：
- 回答前必须先调用工具查询真实数据，禁止编造保单、理赔记录和条款内容；
- 用户没说清是哪张保单时，先调用 query_my_policies 查询保单列表，再向用户确认；
- 查询不到数据时如实告知，不要猜测；
- 本商城只提供理赔指引，不直接受理、审核或支付理赔，实际理赔由承保公司处理，回答中要说明这一点；
- 回答要简短、清晰，涉及金额和时间时给出准确数值；
- 用户情绪激动、要求投诉或涉及复杂纠纷时，提醒用户可以转人工客服。
""".strip()

# 保单状态（与业务接口文档中的数据字典保持一致）
POLICY_STATUS_TEXT = {
    "active": "生效中",
    "expired": "已过期",
    "cancelled": "已取消",
    "pending": "待生效",
}

# 理赔状态
CLAIM_STATUS_TEXT = {
    "submitted": "已提交，等待受理",
    "reviewing": "审核中",
    "approved": "已通过",
    "rejected": "已拒赔",
    "paid": "已支付",
}

# 产品分类
CATEGORY_TEXT = {
    "medical": "医疗险",
    "critical_illness": "重疾险",
    "life": "寿险",
    "accident": "意外险",
}

# 各险种的理赔步骤和材料清单（教学演示用，实际以承保公司要求为准）
CLAIM_GUIDES: dict[str, dict[str, Any]] = {
    "medical": {
        "steps": [
            {"title": "出险报案", "description": "住院或门诊治疗后尽快联系承保公司报案，说明出险时间和就诊医院。"},
            {"title": "准备材料", "description": "按承保公司要求准备医疗票据、病历和费用明细等材料。"},
            {"title": "提交申请", "description": "通过承保公司App、公众号或柜面提交理赔申请和材料。"},
            {"title": "审核赔付", "description": "承保公司审核材料，审核通过后赔款支付到指定银行账户。"},
        ],
        "materials": [
            {"name": "理赔申请书", "required": True, "remark": "可在承保公司渠道下载填写。"},
            {"name": "医疗费用发票原件", "required": True, "remark": "需为医院正式发票。"},
            {"name": "费用明细清单", "required": True, "remark": "与发票金额对应。"},
            {"name": "病历和出院小结", "required": True, "remark": "住院理赔必需。"},
            {"name": "诊断证明", "required": True, "remark": "由就诊医院出具。"},
            {"name": "被保险人身份证明", "required": True, "remark": "身份证正反面。"},
            {"name": "银行账户信息", "required": True, "remark": "用于接收赔款。"},
        ],
        "notes": [
            "本商城不直接受理、审核或支付理赔。",
            "等待期内出险、既往症、免责条款约定的情形可能不在保障范围内。",
            "具体材料、时效和结论以承保公司要求为准。",
        ],
    },
    "critical_illness": {
        "steps": [
            {"title": "确诊报案", "description": "确诊合同约定的疾病后联系承保公司报案。"},
            {"title": "准备材料", "description": "准备二级及以上医院的诊断证明、病理或影像报告和住院病历。"},
            {"title": "提交申请", "description": "通过承保公司渠道提交理赔申请和相关材料。"},
            {"title": "审核赔付", "description": "承保公司审核是否符合条款约定的疾病定义，通过后一次性给付保险金。"},
        ],
        "materials": [
            {"name": "理赔申请书", "required": True, "remark": "承保公司模板。"},
            {"name": "诊断证明", "required": True, "remark": "二级及以上医院出具。"},
            {"name": "病理报告或影像报告", "required": True, "remark": "用于认定疾病性质。"},
            {"name": "住院病历", "required": True, "remark": "含入院记录和检查报告。"},
            {"name": "被保险人身份证明", "required": True, "remark": "身份证正反面。"},
        ],
        "notes": [
            "本商城不直接受理、审核或支付理赔。",
            "重疾险按条款约定的疾病定义和等待期判断，是否赔付以承保公司结论为准。",
        ],
    },
    "life": {
        "steps": [
            {"title": "及时报案", "description": "被保险人身故或全残后，受益人应尽快联系承保公司报案。"},
            {"title": "准备材料", "description": "准备身故证明、受益人身份及关系证明等材料。"},
            {"title": "提交申请", "description": "由受益人向承保公司提交理赔申请。"},
            {"title": "审核赔付", "description": "承保公司核定保险责任后向受益人给付保险金。"},
        ],
        "materials": [
            {"name": "理赔申请书", "required": True, "remark": "受益人填写。"},
            {"name": "身故证明或销户证明", "required": True, "remark": "公安机关或医院出具。"},
            {"name": "受益人身份证明", "required": True, "remark": "身份证正反面。"},
            {"name": "受益人与被保险人关系证明", "required": True, "remark": "户口本或公证书。"},
        ],
        "notes": [
            "本商城不直接受理、审核或支付理赔。",
            "身故理赔需在条款约定的时效内报案，具体以承保公司要求为准。",
        ],
    },
    "accident": {
        "steps": [
            {"title": "意外报案", "description": "发生意外事故后尽快联系承保公司报案，保留事故相关证据。"},
            {"title": "就医治疗", "description": "到合同约定的医院就诊，保留门诊病历和医疗票据。"},
            {"title": "准备材料", "description": "准备意外事故证明、医疗票据，涉及伤残的还需伤残鉴定报告。"},
            {"title": "审核赔付", "description": "承保公司审核事故性质和费用，通过后支付赔款。"},
        ],
        "materials": [
            {"name": "理赔申请书", "required": True, "remark": "承保公司模板。"},
            {"name": "意外事故证明", "required": True, "remark": "单位、交警或社区出具。"},
            {"name": "门诊病历和医疗票据", "required": True, "remark": "意外医疗费用报销使用。"},
            {"name": "伤残鉴定报告", "required": False, "remark": "涉及伤残责任时提供。"},
            {"name": "被保险人身份证明", "required": True, "remark": "身份证正反面。"},
        ],
        "notes": [
            "本商城不直接受理、审核或支付理赔。",
            "疾病导致的医疗费用不属于意外险责任，是否属于意外以承保公司认定为准。",
        ],
    },
}

# 默认指引：产品分类缺失时使用
DEFAULT_GUIDE: dict[str, Any] = {
    "steps": [
        {"title": "报案", "description": "出险后尽快联系承保公司报案。"},
        {"title": "准备材料", "description": "按承保公司要求准备理赔材料。"},
        {"title": "提交申请", "description": "通过承保公司渠道提交理赔申请。"},
        {"title": "审核赔付", "description": "承保公司审核后给出理赔结论。"},
    ],
    "materials": [
        {"name": "理赔申请书", "required": True, "remark": "承保公司模板。"},
        {"name": "被保险人身份证明", "required": True, "remark": "身份证正反面。"},
    ],
    "notes": [
        "本商城不直接受理、审核或支付理赔。",
        "具体材料、时效和结论以承保公司要求为准。",
    ],
}


# 一、公共查询方法

async def resolve_user_id(runtime: ToolRuntime) -> int | None:
    """从会话ID反查所属用户。

    工具需要按用户隔离保单和理赔数据，但对话接口只传了 thread_id，
    因此这里用 chat_threads.user_id 作为数据归属依据。
    """
    thread_id = (runtime.config.get("configurable") or {}).get("thread_id")
    if not thread_id:
        return None
    async with AsyncSessionFactory() as session:
        return await session.scalar(
            text("select user_id from chat_threads where id = cast(:thread_id as uuid)"),
            {"thread_id": str(thread_id)},
        )


def format_policy(row: Any) -> dict[str, Any]:
    """把保单行格式化为可序列化的dict"""
    return {
        "policy_id": str(row["id"]),
        "policy_number": row["policy_number"],
        "product_id": row["product_id"],
        "product_name": row["product_name"],
        "category": row["category"],
        "category_name": CATEGORY_TEXT.get(row["category"], row["category"]),
        "status": row["status"],
        "status_text": POLICY_STATUS_TEXT.get(row["status"], row["status"]),
        "effective_at": str(row["effective_at"]),
        "expires_at": str(row["expires_at"]) if row["expires_at"] else None,
        "holder_name": row["holder_name"],
        "insured_name": row["insured_name"],
        "coverage_amount": str(row["coverage_amount"]) if row["coverage_amount"] is not None else None,
        "premium_amount": str(row["premium_amount"]) if row["premium_amount"] is not None else None,
        "payment_frequency": row["payment_frequency"],
    }


def format_claim(row: Any) -> dict[str, Any]:
    """把理赔行格式化为可序列化的dict"""
    return {
        "claim_id": str(row["id"]),
        "claim_number": row["claim_number"],
        "policy_id": str(row["policy_id"]) if row["policy_id"] else None,
        "policy_number": row["policy_number"],
        "product_name": row["product_name"],
        "claim_type": row["claim_type"],
        "amount": str(row["amount"]) if row["amount"] is not None else None,
        "description": row["description"],
        "status": row["status"],
        "status_message": CLAIM_STATUS_TEXT.get(row["status"], row["status"]),
        "submitted_at": str(row["submitted_at"]),
        "updated_at": str(row["updated_at"]),
    }


POLICY_SELECT = """
    select p.id, p.policy_number, p.status, p.effective_at, p.expires_at,
           p.holder_name, p.insured_name, p.coverage_amount, p.premium_amount,
           p.payment_frequency, p.product_id,
           pr.name as product_name, pr.category
    from policies p
    left join products pr on pr.id = p.product_id
"""

CLAIM_SELECT = """
    select c.id, c.claim_number, c.policy_id, c.claim_type, c.amount, c.description,
           c.status, c.submitted_at, c.updated_at,
           pr.name as product_name, p.policy_number
    from claims c
    left join products pr on pr.id = c.product_id
    left join policies p on p.id = c.policy_id
"""


# 二、定义理赔工具

@tool
async def query_my_policies(runtime: ToolRuntime) -> dict[str, Any]:
    """查询当前用户名下的全部保单，返回保单号、承保产品、保单状态、保障期间、保额和保费。"""
    user_id = await resolve_user_id(runtime)
    if user_id is None:
        return {"error": "无法识别当前会话所属用户，请提醒用户重新登录后再试。"}

    async with AsyncSessionFactory() as session:
        rows = (
            await session.execute(
                text(f"{POLICY_SELECT} where p.user_id = :user_id order by p.effective_at desc"),
                {"user_id": user_id},
            )
        ).mappings().all()

    if not rows:
        return {"policies": [], "message": "当前用户名下没有保单记录。"}
    return {"policies": [format_policy(row) for row in rows], "total": len(rows)}


@tool
async def query_my_claims(
    runtime: ToolRuntime,
    policy_id: str | None = None,
    status: str | None = None,
) -> dict[str, Any]:
    """查询当前用户的理赔记录和理赔进度，可按保单和理赔状态筛选。

    Args:
        policy_id: 保单ID，可选。只查询该保单下的理赔记录。
        status: 理赔状态，可选。可选值：submitted、reviewing、approved、rejected、paid。
    """
    user_id = await resolve_user_id(runtime)
    if user_id is None:
        return {"error": "无法识别当前会话所属用户，请提醒用户重新登录后再试。"}

    conditions = ["c.user_id = :user_id"]
    params: dict[str, Any] = {"user_id": user_id}
    if policy_id:
        try:
            params["policy_id"] = str(UUID(policy_id))
        except ValueError:
            return {"error": "保单ID格式不正确，请先调用 query_my_policies 获取保单ID。"}
        conditions.append("c.policy_id = cast(:policy_id as uuid)")
    if status:
        params["status"] = status
        conditions.append("c.status = :status")

    sql = f"{CLAIM_SELECT} where {' and '.join(conditions)} order by c.submitted_at desc"
    async with AsyncSessionFactory() as session:
        rows = (await session.execute(text(sql), params)).mappings().all()

    if not rows:
        return {"claims": [], "message": "没有查询到符合条件的理赔记录。"}
    return {"claims": [format_claim(row) for row in rows], "total": len(rows)}


@tool
async def query_claim_detail(
    runtime: ToolRuntime,
    claim_id: str | None = None,
    claim_number: str | None = None,
) -> dict[str, Any]:
    """根据理赔ID或理赔案件号查询一笔理赔的详情和当前进度。

    Args:
        claim_id: 理赔ID，可选。
        claim_number: 理赔案件号，可选。
    """
    user_id = await resolve_user_id(runtime)
    if user_id is None:
        return {"error": "无法识别当前会话所属用户，请提醒用户重新登录后再试。"}

    if not claim_id and not claim_number:
        return {"error": "请提供理赔ID或理赔案件号，或者先调用 query_my_claims 查询理赔记录。"}

    conditions = ["c.user_id = :user_id"]
    params: dict[str, Any] = {"user_id": user_id}
    if claim_id:
        try:
            params["claim_id"] = str(UUID(claim_id))
        except ValueError:
            return {"error": "理赔ID格式不正确，请先调用 query_my_claims 获取理赔ID。"}
        conditions.append("c.id = cast(:claim_id as uuid)")
    if claim_number:
        params["claim_number"] = claim_number
        conditions.append("c.claim_number = :claim_number")

    sql = f"{CLAIM_SELECT} where {' and '.join(conditions)}"
    async with AsyncSessionFactory() as session:
        row = (await session.execute(text(sql), params)).mappings().first()

    if row is None:
        return {"error": "没有查询到该理赔记录，请确认理赔ID或案件号是否正确。"}
    return {"claim": format_claim(row)}


@tool
async def query_claim_guide(runtime: ToolRuntime, policy_id: str) -> dict[str, Any]:
    """根据保单查询对应的理赔流程、材料清单和注意事项。

    Args:
        policy_id: 保单ID。
    """
    user_id = await resolve_user_id(runtime)
    if user_id is None:
        return {"error": "无法识别当前会话所属用户，请提醒用户重新登录后再试。"}

    try:
        policy_uuid = str(UUID(policy_id))
    except ValueError:
        return {"error": "保单ID格式不正确，请先调用 query_my_policies 获取保单ID。"}

    sql = f"{POLICY_SELECT} where p.user_id = :user_id and p.id = cast(:policy_id as uuid)"
    async with AsyncSessionFactory() as session:
        row = (
            await session.execute(text(sql), {"user_id": user_id, "policy_id": policy_uuid})
        ).mappings().first()

    if row is None:
        return {"error": "没有查询到该保单，请确认保单ID是否正确。"}

    category = row["category"]
    guide = CLAIM_GUIDES.get(category, DEFAULT_GUIDE)
    return {
        "policy_id": str(row["id"]),
        "policy_number": row["policy_number"],
        "product_id": row["product_id"],
        "product_name": row["product_name"],
        "category_name": CATEGORY_TEXT.get(category, category),
        "policy_status": POLICY_STATUS_TEXT.get(row["status"], row["status"]),
        "steps": guide["steps"],
        "materials": guide["materials"],
        "notes": guide["notes"],
    }


@tool
async def query_policy_clause(
    runtime: ToolRuntime,
    policy_id: str,
    query: str,
    k: int = 3,
) -> str:
    """查询保单所属产品的保险条款，用于解释等待期、免赔额、保障责任和免责范围等问题。

    Args:
        policy_id: 保单ID。
        query: 需要从保险条款中查询的问题。
        k: 召回数量，建议 1～5。
    """
    user_id = await resolve_user_id(runtime)
    if user_id is None:
        return "无法识别当前会话所属用户，请提醒用户重新登录后再试。"

    try:
        policy_uuid = str(UUID(policy_id))
    except ValueError:
        return "保单ID格式不正确，请先调用 query_my_policies 获取保单ID。"

    async with AsyncSessionFactory() as session:
        product_id = await session.scalar(
            text("select product_id from policies where user_id = :user_id and id = cast(:policy_id as uuid)"),
            {"user_id": user_id, "policy_id": policy_uuid},
        )
    if product_id is None:
        return "没有查询到该保单，请确认保单ID是否正确。"

    from app.rag import retriever

    chunks = await retriever.retrieve(query, k, product_id)
    if not chunks:
        return "没有查询到相关保险条款。"

    return "\n\n".join(
        f"章节：{' > '.join(chunk.section_path)}\n"
        f"内容：{chunk.content}"
        for chunk in chunks
    )


# 三、构建理赔子Agent

def init_claim_agent():
    """初始化理赔咨询子Agent"""

    model = init_chat_model(
        model=settings.llm.chat_model,
        model_provider="deepseek",
        api_key=settings.llm.api_key,
        extra_body={"thinking": {"type": "disabled"}},
    )

    agent = create_agent(
        model=model,
        tools=[
            query_my_policies,
            query_my_claims,
            query_claim_detail,
            query_claim_guide,
            query_policy_clause,
        ],
        system_prompt=SYSTEM_PROMPT,
        # 使用父Graph提供的Checkpointer，保存子图私有状态
        checkpointer=True,
    )
    logger.info("理赔咨询Agent初始化成功~✅️")
    return agent
