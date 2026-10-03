"""تحلیل سئو متن فارسی — امتیازدهی محلی + نکات بهبود.

بدون سرویس خارجی: طول متن، ساختار تیترها، عنوان/توضیحات متا، کلمه کلیدی،
لینک داخلی و خوانایی پاراگراف‌ها بررسی و به یک درصد موفقیت (۰ تا ۱۰۰) تبدیل می‌شود.
"""
from __future__ import annotations

import re

# طول استاندارد گوگل (بر حسب کاراکتر)
SEO_TITLE_MIN, SEO_TITLE_MAX = 25, 60
SEO_DESC_MIN, SEO_DESC_MAX = 70, 155
# طول مطلوب متن فارسی (کلمه)
BODY_MIN, BODY_GOOD = 600, 1200
# حداکثر کلمه برای یک پاراگراف خوانا
PARA_MAX_WORDS = 90

# کلمات ایست فارسی که در تحلیل کلمه کلیدی نباید شمرده شوند
STOP_WORDS = {
    "و", "در", "به", "از", "که", "را", "با", "این", "است", "های", "ها", "برای",
    "آن", "یک", "بر", "تا", "هم", "یا", "می", "شود", "شده", "کرد", "کند",
    "باشد", "دارد", "دارند", "شما", "ما", "او", "اما", "اگر", "چه", "چون",
    "هر", "همه", "دیگر", "نیز", "وقتی", "روی", "زیر", "بین", "بعد", "قبل",
    "روش", "هایی", "بصورت", "کنید", "شمار", "دو", "سه", "توانید", "کنیم",
}


def fa_words(text: str) -> list[str]:
    """کلمات معنادار فارسی: حذف کلمات ایست و نشانه‌گذاری."""
    words = re.findall(r"[\w\u0600-\u06FF]+", text)
    return [w for w in words if len(w) > 2 and w.lower() not in STOP_WORDS]


def _fa_num(n: int) -> str:
    return f"{n:,}".translate(str.maketrans("0123456789,", "۰۱۲۳۴۵۶۷۸۹٬"))


def analyze_seo(
    title: str,
    body: str,
    excerpt: str = "",
    seo_title: str = "",
    seo_description: str = "",
    category: str = "",
) -> dict:
    """امتیاز سئو (۰-۱۰۰) + ریز معیارها + نکات بهبود."""
    text = body or ""

    # متن ساده برای شمارش کلمات
    plain = re.sub(r"^[\s#*>\-]+", "", text, flags=re.MULTILINE)
    plain = re.sub(r"\s+", " ", plain).strip()

    words = fa_words(plain)
    word_count = len(words)
    unique_ratio = (len(set(words)) / word_count) if word_count else 0.0

    h2 = len(re.findall(r"^##\s+\S", text, flags=re.MULTILINE))
    h3 = len(re.findall(r"^###\s+\S", text, flags=re.MULTILINE))
    bullets = len(re.findall(r"^[-*]\s+\S", text, flags=re.MULTILINE))
    links = len(re.findall(r"\]\(/", text))  # لینک داخلی مارک‌داون
    paragraphs = [
        p.strip()
        for p in re.split(r"\n\s*\n", text)
        if p.strip() and not p.lstrip().startswith(("#", "-", "*"))
    ]
    long_paras = sum(1 for p in paragraphs if len(fa_words(p)) > PARA_MAX_WORDS)

    checks: list[tuple[str, int, int]] = []

    # ۱) طول متن (۲۰)
    if word_count >= BODY_GOOD:
        checks.append(("طول متن", 20, 20))
    elif word_count >= BODY_MIN:
        checks.append(("طول متن", 14, 20))
    elif word_count >= 300:
        checks.append(("طول متن", 8, 20))
    else:
        checks.append(("طول متن", 2, 20))

    # ۲) ساختار تیترها (۱۵)
    if h2 >= 3:
        checks.append(("تیترهای H2", 15, 15))
    elif h2 == 2:
        checks.append(("تیترهای H2", 11, 15))
    elif h2 == 1:
        checks.append(("تیترهای H2", 6, 15))
    else:
        checks.append(("تیترهای H2", 0, 15))

    # ۳) عنوان سئو (۱۵)
    eff_title = (seo_title or title or "").strip()
    t_len = len(eff_title)
    if SEO_TITLE_MIN <= t_len <= SEO_TITLE_MAX:
        checks.append(("عنوان سئو", 15, 15))
    elif t_len < SEO_TITLE_MIN:
        checks.append(("عنوان سئو", 6, 15))
    else:
        checks.append(("عنوان سئو", 5, 15))

    # ۴) توضیحات متا (۱۵)
    eff_desc = (seo_description or excerpt or "").strip()
    d_len = len(eff_desc)
    if SEO_DESC_MIN <= d_len <= SEO_DESC_MAX:
        checks.append(("توضیحات متا", 15, 15))
    elif d_len < SEO_DESC_MIN:
        checks.append(("توضیحات متا", 6, 15))
    else:
        checks.append(("توضیحات متا", 5, 15))

    # ۵) تکرار طبیعی کلمه کلیدی عنوان در متن (۱۵)
    title_words = list(dict.fromkeys(fa_words(title or "")))  # حذف تکراری، حفظ ترتیب
    if not title_words:
        kw_score = 5
    else:
        hits = sum(1 for w in title_words if w in words)
        ratio = hits / len(title_words)
        if ratio >= 0.6:
            kw_score = 15
        elif hits > 0:
            kw_score = 8
        else:
            kw_score = 0
    checks.append(("کلمه کلیدی اصلی", kw_score, 15))

    # ۶) لینک داخلی (۱۰)
    if links >= 2:
        checks.append(("لینک داخلی", 10, 10))
    elif links == 1:
        checks.append(("لینک داخلی", 6, 10))
    else:
        checks.append(("لینک داخلی", 0, 10))

    # ۷) خوانایی (۱۰)
    readability = 0
    if paragraphs and long_paras == 0:
        readability += 5
    if word_count >= 100 and unique_ratio >= 0.55:
        readability += 5
    checks.append(("خوانایی و پاراگراف‌بندی", readability, 10))

    total_max = sum(m for _, _, m in checks)
    total_got = sum(g for _, g, _ in checks)
    score = round((total_got / total_max) * 100) if total_max else 0

    # ---------------- نکات بهبود ----------------
    tips: list[dict[str, str]] = []

    def tip(level: str, text: str) -> None:
        tips.append({"level": level, "text": text})

    if word_count < BODY_MIN:
        tip(
            "bad",
            f"متن کوتاه است ({_fa_num(word_count)} کلمه). برای رتبه‌گیری در گوگل حداقل "
            f"{_fa_num(BODY_MIN)} کلمه بنویسید؛ ایده‌آل {_fa_num(BODY_GOOD)} کلمه است.",
        )
    elif word_count < BODY_GOOD:
        tip(
            "warn",
            f"طول متن {_fa_num(word_count)} کلمه است؛ با افزودن حدود "
            f"{_fa_num(BODY_GOOD - word_count)} کلمه دیگر، عمق مقاله و شانس رتبه‌گیری بالاتر می‌رود.",
        )

    if h2 < 2:
        tip("bad", "متن باید حداقل ۲ تیتر ## (H2) داشته باشد؛ گوگل متن را بر اساس این تیترها بخش‌بندی می‌کند.")
    if h2 >= 3 and h3 == 0:
        tip("info", "برای ساختار بهتر، زیرمجموعه‌ها را با ### (H3) هم اضافه کنید.")

    if not eff_desc:
        tip("bad", "توضیحات متا (SEO Description) خالی است؛ بین ۷۰ تا ۱۵۵ کاراکتر بنویسید.")
    elif d_len < SEO_DESC_MIN:
        tip("bad", f"توضیحات متا فقط {d_len} کاراکتر است؛ آن را به حداقل {_fa_num(SEO_DESC_MIN)} کاراکتر برسانید.")
    elif d_len > SEO_DESC_MAX:
        tip("warn", f"توضیحات متا {_fa_num(d_len)} کاراکتر است و در نتایج گوگل بریده می‌شود؛ به زیر {_fa_num(SEO_DESC_MAX)} کاراکتر کاهش دهید.")

    if not eff_title:
        tip("bad", "عنوان سئو خالی است؛ عنوان اصلی مقاله به‌عنوان عنوان سئو استفاده می‌شود.")
    elif t_len < SEO_TITLE_MIN:
        tip("warn", f"عنوان سئو {_fa_num(t_len)} کاراکتر است و برای نتایج گوگل کوتاه است؛ بین {_fa_num(SEO_TITLE_MIN)} تا {_fa_num(SEO_TITLE_MAX)} کاراکتر بهینه است.")
    elif t_len > SEO_TITLE_MAX:
        tip("warn", f"عنوان سئو {_fa_num(t_len)} کاراکتر است؛ در نتایج گوگل بریده می‌شود.")

    if title_words and kw_score == 0:
        tip("bad", "عبارت‌های اصلی عنوان در متن مقاله نیامده‌اند؛ آن‌ها را طبیعی و بدون تکرار زیاد به کار ببرید.")
    elif title_words and kw_score == 8:
        tip("warn", "کلمه کلیدی اصلی کم در متن تکرار شده؛ ۲ تا ۳ بار استفاده طبیعی کافی است.")

    if links < 2:
        tip("warn", "به مقالات یا صفحات دیگر سایت لینک داخلی بدهید (مثلاً [متن](/blog/slug)) — اعتبار صفحه را بالا می‌برد.")

    if bullets == 0 and word_count > 200:
        tip("warn", "از فهرست‌های بولتی (-) استفاده کنید تا متن سریع‌تر اسکن و بهتر فهمیده شود.")

    if long_paras:
        tip("warn", f"{_fa_num(long_paras)} پاراگراف بیش از {_fa_num(PARA_MAX_WORDS)} کلمه دارند؛ آن‌ها را بشکنید تا خواندن راحت‌تر شود.")

    if word_count >= 100 and unique_ratio < 0.5:
        tip("warn", "واژگان مقاله تکراری زیاد است؛ برای تنوع از مترادف‌ها استفاده کنید.")

    if not bullets and not h2:
        tip("info", "متن کاملاً بدون ساختار است؛ حداقل تیتر و فهرست اضافه کنید.")

    if category and category not in plain:
        tip("info", f"نام دسته‌بندی «{category}» داخل متن نیامده؛ یک‌بار به‌صورت طبیعی ذکر کنید.")

    if not (seo_description or "").strip() and (excerpt or "").strip():
        tip("info", "خلاصه مقاله به‌عنوان توضیحات متا استفاده می‌شود؛ بهتر است توضیحات اختصاصی بنویسید.")

    if not tips:
        tip("success", "مقاله از نظر سئو وضعیت خوبی دارد؛ آن را منتشر کنید.")

    # ---------------- جمع‌بندی ----------------
    if score >= 80:
        grade, grade_tone = "عالی", "success"
    elif score >= 60:
        grade, grade_tone = "خوب", "warn"
    elif score >= 40:
        grade, grade_tone = "نیاز به بهبود", "warn"
    else:
        grade, grade_tone = "ضعیف", "bad"

    return {
        "score": score,
        "grade": grade,
        "gradeTone": grade_tone,
        "checks": [
            {"name": name, "got": got, "max": mx, "percent": round((got / mx) * 100) if mx else 0}
            for name, got, mx in checks
        ],
        "tips": tips,
        "metrics": {
            "words": word_count,
            "h2": h2,
            "h3": h3,
            "bullets": bullets,
            "links": links,
            "paragraphs": len(paragraphs),
            "readMinutes": max(1, round(word_count / 200)) if word_count else 0,
            "titleLength": t_len,
            "descriptionLength": d_len,
        },
    }