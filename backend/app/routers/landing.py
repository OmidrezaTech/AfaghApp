from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import JSON, Column, String, Table
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_admin
from app.database import Base, get_db
from app.services.uploads import extension_of, save_upload

router = APIRouter(tags=["landing"])
publications = Table(
    "landing_publications", Base.metadata,
    Column("page", String(24), primary_key=True),
    Column("data", JSON, nullable=False),
)

Short = Annotated[str, Field(max_length=180)]
Body = Annotated[str, Field(max_length=1600)]
ImagePath = Annotated[str, Field(pattern=r"^/(?:landing/|uploads/landing/)[\w.-]+\.(?:webp|png|jpg|jpeg)$", max_length=255)]


class Step(BaseModel):
    title: Short
    text: Body


class Question(BaseModel):
    q: Short
    a: Body


class Featured(BaseModel):
    serviceId: int = Field(ge=1)


class BlockProps(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str = Field(min_length=1, max_length=100)
    title: Short = ""
    kicker: Short = ""
    subtitle: Short = ""
    text: Body = ""
    primaryLabel: Short = ""
    secondaryLabel: Short = ""
    image: ImagePath | None = None
    imageAlt: Short = ""
    featured: list[Featured] = Field(default_factory=list, max_length=20)
    steps: list[Step] = Field(default_factory=list, max_length=8)
    questions: list[Question] = Field(default_factory=list, max_length=24)


class Block(BaseModel):
    type: Literal["Hero", "Popular", "Directory", "Journey", "Notices", "Guides", "Faq"]
    props: BlockProps


class LandingData(BaseModel):
    content: list[Block] = Field(min_length=1, max_length=7)
    root: dict[str, dict[str, Short]] = Field(default_factory=dict, max_length=1)
    zones: dict = Field(default_factory=dict, max_length=0)

    @model_validator(mode="after")
    def check_layout(self):
        kinds = [block.type for block in self.content]
        ids = [block.props.id for block in self.content]
        if "Hero" not in kinds or len(set(kinds)) != len(kinds) or len(set(ids)) != len(ids):
            raise ValueError("یک بلوک هیرو لازم است. هر بخش را فقط یک بار در صفحه قرار دهید.")
        return self


@router.get("/api/content/landing")
async def read_landing(db: AsyncSession = Depends(get_db)):
    return await db.scalar(publications.select().with_only_columns(publications.c.data).where(publications.c.page == "home"))


@router.put("/api/admin/landing", dependencies=[Depends(get_current_admin)])
async def publish_landing(body: LandingData, db: AsyncSession = Depends(get_db)):
    insert = postgres_insert if db.get_bind().dialect.name == "postgresql" else sqlite_insert
    data = body.model_dump(exclude_none=True, exclude_unset=True)
    query = insert(publications).values(page="home", data=data)
    await db.execute(query.on_conflict_do_update(index_elements=["page"], set_={"data": query.excluded.data}))
    await db.commit()
    return {"ok": True}


@router.post("/api/admin/landing/image", dependencies=[Depends(get_current_admin)])
async def upload_landing_image(file: UploadFile = File(...)):
    ext = extension_of(file.filename)
    header = await file.read(12)
    await file.seek(0)
    if not (
        ext in {".jpg", ".jpeg"} and header.startswith(b"\xff\xd8\xff")
        or ext == ".png" and header.startswith(b"\x89PNG\r\n\x1a\n")
        or ext == ".webp" and header.startswith(b"RIFF") and header[8:12] == b"WEBP"
    ):
        raise HTTPException(400, "تصویر JPG، PNG یا WebP انتخاب کنید.")
    return {"url": await save_upload(file, "landing")}
