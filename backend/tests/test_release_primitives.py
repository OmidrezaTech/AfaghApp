"""Offline tests of actual password, response parsing, and encrypted storage code."""
import importlib.util
import logging
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from app.passwords import hash_password, verify_password
from app.sms_protocol import valid_console_key, valid_legacy_key, valid_body_id, parse_console_response, parse_legacy_pattern_response
from app.setup_protocol import trusted_setup_origin

KEY = "qa-console-key"


def load_core_module(name):
    # These modules are independent of the web stack. Avoid app.core's eagerly
    # imported authorization helpers so this suite also runs without FastAPI.
    file = Path(__file__).resolve().parents[1] / "app" / "core" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(name, file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class PasswordTests(unittest.TestCase):
    def test_roundtrip_and_wrong_password(self):
        password = " رمز عبور تستی "
        encoded = hash_password(password)
        self.assertNotIn(password, encoded)
        self.assertLess(len(encoded), 255)
        self.assertTrue(verify_password(password, encoded))
        self.assertFalse(verify_password(password.strip(), encoded))

    def test_salted_hash(self):
        self.assertNotEqual(hash_password("Sample-pass"), hash_password("Sample-pass"))

    def test_invalid_password(self):
        for password in ("", "short", "        ", "x" * 1025):
            with self.subTest(password_length=len(password)):
                with self.assertRaises(ValueError):
                    hash_password(password)

    def test_malformed_hashes_fail_closed(self):
        for value in ("plaintext", "pbkdf2_sha256$999999999$aa$bb", "", None):
            with self.subTest(value=value):
                self.assertFalse(verify_password("Sample-pass", value))


class ConsoleProtocolTests(unittest.TestCase):
    def test_key_validations(self):
        self.assertTrue(valid_console_key(KEY))
        for key in ("", "https://example.com/api/key", "../key", "test key", "x" * 257):
            with self.subTest(key=key):
                self.assertFalse(valid_console_key(key))

    def test_body_id_validation(self):
        self.assertTrue(valid_body_id("378438"))
        for value in ("", "0", "-1", "1.0", "۱۲۳", "2147483648", "9" * 10000):
            self.assertFalse(valid_body_id(value))

    def test_positive_receipt_is_accepted(self):
        ok, _, _ = parse_console_response("send/shared", 200, {"recId": "12345678901234567"}, KEY)
        self.assertTrue(ok)

    def test_2xx_without_valid_receipt_is_rejected(self):
        for receipt in (None, "", 0, -1, False, "error"):
            with self.subTest(receipt=receipt):
                ok, _, _ = parse_console_response("send/shared", 200, {"recId": receipt}, KEY)
                self.assertFalse(ok)

    def test_http_error_never_reports_success(self):
        ok, _, _ = parse_console_response("send/shared", 401, {"recId": 123456}, KEY)
        self.assertFalse(ok)

    def test_key_redaction(self):
        ok, data, message = parse_console_response("send/shared", 400, {"status": f"Invalid {KEY}"}, KEY)
        self.assertFalse(ok)
        self.assertEqual(data, {})
        self.assertNotIn(KEY, message)

    def test_credit_zero_is_valid(self):
        ok, _, _ = parse_console_response("receive/credit", 200, {"amount": 0, "status": ""}, KEY)
        self.assertTrue(ok)

    def test_invalid_credit(self):
        for amount in (None, "NaN", "Infinity", -1, "error"):
            self.assertFalse(parse_console_response("receive/credit", 200, {"amount": amount}, KEY)[0])

    def test_non_object_response(self):
        self.assertFalse(parse_console_response("send/shared", 200, ["unexpected"], KEY)[0])


class SharedNumberRestTests(unittest.TestCase):
    def test_api_key_is_opaque(self):
        self.assertTrue(valid_legacy_key("example+key/with="))
        for value in ("", "http://example.invalid", "https://example.invalid/key", "enc:v1:abc", "key with space", "key\n", "x" * 257):
            self.assertFalse(valid_legacy_key(value))

    def test_exact_documented_success(self):
        for receipt in ("1234567890123456", 123456789012345678):
            self.assertTrue(parse_legacy_pattern_response({"Value": receipt, "RetStatus": 1, "StrRetStatus": "Ok"})[0])

    def test_short_receipt_and_conflicting_status_rejected(self):
        for payload in (
            {"Value": "123", "RetStatus": 1, "StrRetStatus": "Ok"},
            {"Value": "123456789012345678", "RetStatus": 35, "StrRetStatus": "InvalidData"},
            {"Value": "123456789012345678", "RetStatus": 1, "StrRetStatus": "InvalidData"},
            {"Value": "123456789012345678", "StrRetStatus": "Ok"},
            {"Value": "-110", "RetStatus": 1, "StrRetStatus": "Ok"},
        ):
            with self.subTest(payload=payload):
                self.assertFalse(parse_legacy_pattern_response(payload)[0])

    def test_documented_error_codes(self):
        for code, expected in (("-110", "API Key"), ("-109", "IP"), ("-108", "مسدود"), ("-4", "الگو"), ("-5", "متغیر"), ("19", "روزانه"), ("0", "نام کاربری")):
            ok, data, message = parse_legacy_pattern_response({"Value": code, "RetStatus": 35, "StrRetStatus": "InvalidData"})
            self.assertFalse(ok)
            self.assertEqual(data, {})
            self.assertIn(expected, message)

    def test_console_rejection_explains_wrong_transport(self):
        for status_code in (200, 400, 401):
            ok, data, message = parse_console_response("send/shared", status_code, {"status": "کلید کنسول معتبر نیست", "recId": "1234567890123456"}, KEY)
            self.assertFalse(ok)
            self.assertEqual(data, {})
            self.assertIn("REST", message)
            self.assertIn("نام کاربری", message)


class SetupOriginTests(unittest.TestCase):
    allowed = "https://afaghapp.ir, https://app.afaghapp.ir:8443"

    def test_configured_https_and_default_ports(self):
        for origin in ("https://afaghapp.ir", "https://afaghapp.ir:443", "https://app.afaghapp.ir:8443"):
            with self.subTest(origin=origin):
                self.assertTrue(trusted_setup_origin(origin, self.allowed))

    def test_local_development(self):
        for origin in ("http://localhost:3000", "http://127.0.0.1:3101", "http://[::1]:3000"):
            self.assertTrue(trusted_setup_origin(origin, self.allowed))

    def test_untrusted_https_and_wrong_port(self):
        for origin in (None, "null", "http://afaghapp.ir", "https://afaghapp.ir:8443", "https://afaghapp.ir.evil.invalid"):
            self.assertFalse(trusted_setup_origin(origin, self.allowed))

    def test_malformed_origin_fails_closed(self):
        for origin in ("https://afaghapp.ir:bad", "http://[::1", "https://user@afaghapp.ir",
                       "https://afaghapp.ir/path", "https://afaghapp.ir?query=1",
                       "https://afaghapp.ir#fragment", "http://localhost:99999",
                       "https://afaghapp.ir:0", "https://afaghapp.ir\n"):
            with self.subTest(origin=origin):
                self.assertFalse(trusted_setup_origin(origin, self.allowed))

    def test_invalid_configured_origin_does_not_break_valid_entry(self):
        self.assertTrue(trusted_setup_origin("https://afaghapp.ir", "https://broken.invalid:bad, https://afaghapp.ir"))


class SecretTests(unittest.TestCase):
    def test_key_persists_and_credential_roundtrips(self):
        module = load_core_module("setting_secrets")
        with tempfile.TemporaryDirectory() as folder:
            key_path = Path(folder) / "secrets" / "sms-settings.key"
            with patch.object(module, "_key_path", return_value=key_path):
                encoded = module.encrypt_setting("melipayamak_api_key", KEY)
                self.assertTrue(encoded.startswith("enc:v1:"))
                self.assertNotIn(KEY, encoded)
                self.assertEqual(key_path.stat().st_mode & 0o777, 0o600)
                self.assertEqual(module.decrypt_setting("melipayamak_api_key", encoded), KEY)
                original = key_path.read_bytes()
                self.assertEqual(module.decrypt_setting("melipayamak_api_key", encoded), KEY)
                self.assertEqual(key_path.read_bytes(), original)

    def test_log_filter_redacts_console_url(self):
        module = load_core_module("logging_config")
        record = logging.LogRecord("httpx", logging.INFO, "", 0,
            "POST https://console.melipayamak.com/api/send/shared/%s", (KEY,), None)
        self.assertTrue(module.PrivacyFilter().filter(record))
        self.assertNotIn(KEY, record.getMessage())


    def test_kavenegar_credentials_and_otp_query_redacted(self):
        module = load_core_module("logging_config")
        record = logging.LogRecord("httpx", logging.INFO, "", 0,
            "GET https://api.kavenegar.com/v1/%s/sms/send.json?message=12345&receptor=09120000000", (KEY,), None)
        self.assertTrue(module.PrivacyFilter().filter(record))
        self.assertNotIn(KEY, record.getMessage())
        self.assertNotIn("12345", record.getMessage())


if __name__ == "__main__":
    unittest.main()
