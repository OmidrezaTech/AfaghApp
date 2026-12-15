"""آپلود فایل - ذخیره در دیسک با نام امن و کنترل حجم."""
from __future__ import annotations

import os
import re
import uuid
from contextlib import suppress

import aiofiles
from fastapi import HTTPException, UploadFile

from app.config import settings

ALLOWED_EXT = {
    ".jpg", ".jpeg", ".png", ".webp", ".gif",
    ".pdf", ".doc", ".docx", ".xls", ".xlsx",
    ".zip", ".rar", ".txt",
}

SAFE_NAME = re.compile(r"[^\w.\-آ-ی]", re.UNICODE)


def _safe_name(name: str) -> str:
    # پسوند جدا می‌شود تا فایل با پسوند تکراری ذخیره نشود (مثلا name.png.png)
    base = os.path.basename(name or "file")
    base = os.path.splitext(base)[0] or base
    base = SAFE_NAME.sub("_", base)[:80]
    if not base:
        base = "file"
    return base


def validate_upload(f: UploadFile) -> None:
    ext = os.path.splitext(f.filename or "")[1].lower()
    if ext not in ALLOWED_EXT:
        raise HTTPException(status_code=400, detail="فرمت فایل مجاز نیست")
    # حجم در route با خواندن چانکی بررسی می‌شود


def extension_of(filename: str | None) -> str:
    return os.path.splitext(filename or "")[1].lower()


async def save_upload(f: UploadFile, subdir: str = "misc") -> str:
    """ذخیره فایل و برگرداندن مسیر نسبی /uploads/<subdir>/<name>."""
    validate_upload(f)
    os.makedirs(os.path.join(settings.UPLOAD_DIR, subdir), exist_ok=True)

    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    ext = extension_of(f.filename)
    fname = f"{uuid.uuid4().hex}_{_safe_name(f.filename or 'file')}{ext}"
    path = os.path.join(settings.UPLOAD_DIR, subdir, fname)

    size = 0
    created = False
    try:
        async with aiofiles.open(path, "xb") as out:
            created = True
            while chunk := await f.read(1024 * 256):
                size += len(chunk)
                if size > max_bytes:
                    raise HTTPException(status_code=400, detail="حجم فایل بیش از حد مجاز است")
                await out.write(chunk)
    except BaseException:
        if created:
            with suppress(FileNotFoundError):
                os.remove(path)
        raise

    return f"/uploads/{subdir}/{fname}"
