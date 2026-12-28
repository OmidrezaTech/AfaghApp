#!/usr/bin/env python3
"""Create the one-time setup verifier interactively; print only its encoded hash."""
import getpass
from pathlib import Path
import sys
import warnings

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from app.setup_protocol import create_owner_password_hash


def main() -> int:
    if not sys.stdin.isatty():
        print("برای تعیین رمز مدیر، دستور را در ترمینال تعاملی اجرا کنید.", file=sys.stderr)
        return 2
    try:
        # Never allow getpass to fall back to visible input.
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            password = getpass.getpass("رمز عبور مدیر (حداقل ۱۲ کاراکتر): ")
            confirmed = getpass.getpass("تکرار رمز عبور مدیر: ")
        if password != confirmed:
            print("رمزها یکسان نیستند.", file=sys.stderr)
            return 2
        print(create_owner_password_hash(password))
    except (ValueError, EOFError, KeyboardInterrupt, getpass.GetPassWarning):
        print("رمز معتبر نیست یا ورود رمز لغو شد؛ تنظیمات قبلی تغییر نکرد.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
