"""FastAPI اپ آفاق‌اپ - نسخه MVP."""
import asyncio
from contextlib import asynccontextmanager
import logging
import os
from pathlib import Path
from secrets import compare_digest
import time

os.makedirs(
    os.path.abspath("./uploads"), exist_ok=True
)  # قبل از mount شدن StaticFiles

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from app.services.cache import CacheUnavailable
from fastapi.openapi.docs import get_swagger_ui_html, get_swagger_ui_oauth2_redirect_html
from fastapi.security import HTTPBasic
from fastapi.staticfiles import StaticFiles
import socketio

from app.config import settings
from app.core.logging_config import banner, setup_logging
from app.core.migrations import run_column_migrations

# ─── لاگ سطح برنامه (اول از همه) ───
setup_logging(debug=settings.DEBUG)
logger = logging.getLogger("afagh.app")
from app.database import engine, AsyncSessionLocal
from app.models.base import Base
import app.models  # noqa: F401  (register all models)
from app.realtime.socket_server import sio
from app.routers import (
    auth,
    users,
    orders,
    chat,
    payments,
    wallet,
    support,
    admin,
    complaints,
    content,
    announcements,
    vault,
    deposit_cards,
    settings as settings_router,
    services as services_router,
    notifications,
    mobile_files,
    mobile_sync,
    landing,
    setup,
)
from app.services.seed import seed_defaults
from app.services.jobs_worker import worker_loop


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("⏳ اتصال به دیتابیس و ساخت جدول‌ها...")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    # ستون‌های جدید را به جدول‌های قدیمی اضافه کن (رفع کرش استارتاپ روی دیتابیس قدیمی)
    await run_column_migrations()
    async with AsyncSessionLocal() as session:
        await seed_defaults(session)
    banner(settings.DEBUG, settings.DATABASE_URL.split("@")[-1])
    if settings.DEBUG:
        # حالت آزمایشی یک کلید جدا دارد و با فعال‌شدن پیامک خاموش می‌شود
        from app.services.sms import debug_otp_mode

        if await debug_otp_mode(session):
            logger.warning(
                "حالت آزمایشی ورود فعال است؛ فقط برای محیط توسعه و دمو.",
            )
        else:
            logger.info("حالت آزمایشی ورود خاموش است — کد تایید با پیامک واقعی می‌رسد")
    logger.info("✅ سرور آماده است")

    worker_task = asyncio.create_task(worker_loop())
    try:
        yield
    finally:
        worker_task.cancel()
    logger.info("👋 سرور خاموش شد")


# FastAPI core app
core_app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "مستندات API وب و اپ موبایل آفاق‌اپ. "
        "برای آزمایش مسیرهای نیازمند ورود، کد پیامک را در `/api/auth/verify-otp` تأیید کنید "
        "و مقدار `token` را در دکمهٔ **Authorize** وارد کنید."
    ),
    docs_url=None,
    lifespan=lifespan,
)

@core_app.exception_handler(CacheUnavailable)
async def unavailable_security_cache(request: Request, exc: CacheUnavailable):
    return JSONResponse(status_code=503, content={"detail": "سرویس امنیتی موقتاً در دسترس نیست؛ دوباره تلاش کنید"}, headers={"Retry-After": "5", "Cache-Control": "no-store"})


@core_app.exception_handler(RequestValidationError)
async def safe_validation_error(request: Request, exc: RequestValidationError):
    # Pydantic's default response includes the submitted input, including secrets.
    return JSONResponse(status_code=422, content={"detail": [
        {"loc": list(error["loc"]), "msg": "مقدار ورودی معتبر نیست", "type": error["type"]}
        for error in exc.errors()
    ]})


docs_auth = HTTPBasic(auto_error=False, realm="AfaghApp API docs")
docs_headers = {"X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store"}


@core_app.middleware("http")
async def protect_api_docs(request: Request, call_next):
    path = request.scope["path"].rstrip("/")
    if path not in {"/docs", "/openapi.json", "/redoc"} and not path.startswith("/docs/"):
        return await call_next(request)

    password = settings.DOCS_PASSWORD.get_secret_value()
    if len(password) < 32:
        return Response(status_code=404, headers=docs_headers)

    try:
        credentials = await docs_auth(request)
    except HTTPException:
        credentials = None

    if credentials is None or credentials.username != "afagh-docs" or not compare_digest(
        credentials.password.encode(), password.encode()
    ):
        return Response(
            status_code=401,
            headers={**docs_headers, "WWW-Authenticate": 'Basic realm="AfaghApp API docs"'},
        )

    response = await call_next(request)
    response.headers.update(docs_headers)
    return response


core_app.mount(
    "/docs/assets",
    StaticFiles(directory=Path(__file__).with_name("swagger_assets")),
    name="swagger-assets",
)


@core_app.get("/docs", include_in_schema=False)
async def swagger_docs():
    return get_swagger_ui_html(
        openapi_url=core_app.openapi_url,
        title=f"{core_app.title} - Swagger UI",
        swagger_js_url="/docs/assets/swagger-ui-bundle.js",
        swagger_css_url="/docs/assets/swagger-ui.css",
        swagger_favicon_url="/docs/assets/favicon-32x32.png",
        oauth2_redirect_url=core_app.swagger_ui_oauth2_redirect_url,
        swagger_ui_parameters={"docExpansion": "none", "filter": True, "validatorUrl": None},
    )


@core_app.get("/docs/oauth2-redirect", include_in_schema=False)
async def swagger_oauth2_redirect():
    return get_swagger_ui_oauth2_redirect_html()

core_app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@core_app.middleware("http")
async def log_requests(request: Request, call_next):
    """لاگ هر درخواست HTTP: متد مسیر وضعیت زمان."""
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        duration = (time.perf_counter() - start) * 1000
        logger.exception("💥 %s %s → 500 (%.0fms)", request.method, request.url.path, duration)
        raise
    if request.url.path == "/api/settings" or request.url.path.startswith(("/api/auth/", "/api/setup/", "/api/settings/")):
        response.headers["Cache-Control"] = "no-store"
    duration = (time.perf_counter() - start) * 1000
    status = response.status_code
    icon = "✅" if status < 400 else ("⚠️" if status < 500 else "❌")
    logger.info(
        "%s %s %s → %d  (%.0fms)",
        icon,
        request.method,
        request.url.path,
        status,
        duration,
    )
    return response

core_app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

core_app.include_router(auth.router)
core_app.include_router(users.router)
core_app.include_router(orders.router)
core_app.include_router(chat.router)
core_app.include_router(payments.router)
core_app.include_router(wallet.router)
core_app.include_router(support.router)
core_app.include_router(admin.router)
core_app.include_router(complaints.router)
core_app.include_router(content.router)
core_app.include_router(announcements.router)
core_app.include_router(vault.router)
core_app.include_router(deposit_cards.router)
core_app.include_router(services_router.router)
core_app.include_router(settings_router.router)
core_app.include_router(notifications.router)
core_app.include_router(mobile_files.router)
core_app.include_router(mobile_sync.router)
core_app.include_router(landing.router)
core_app.include_router(setup.router)


@core_app.get("/api/health")
async def health():
    return {"status": "ok", "app": settings.APP_NAME}


# ASGI app با Socket.IO
app = socketio.ASGIApp(sio, other_asgi_app=core_app, socketio_path="socket.io")
