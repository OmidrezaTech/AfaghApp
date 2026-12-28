#!/usr/bin/env python3
"""Exercise deployment safeguards without Docker, network access or host changes."""
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "deploy-server.sh"
MOCK_TOOL = r'''#!/usr/bin/env python3
import io, json, os, sys, tarfile
from pathlib import Path
tool = Path(sys.argv[0]).name
args = sys.argv[1:]
with open(os.environ["MOCK_LOG"], "a") as log:
    log.write(json.dumps({"tool": tool, "args": args, "cwd": os.getcwd(),
        "shell_credentials": any(key in os.environ for key in ("POSTGRES_PASSWORD", "DOCS_PASSWORD", "SETUP_TOKEN", "SETUP_ALLOWED_IP", "SETUP_OWNER_PASSWORD_HASH"))}) + "\n")
if tool == "docker":
    if args[:2] == ["volume", "inspect"]:
        sys.exit(0 if os.environ.get("MOCK_EXISTING_DATABASE") else 1)
    if args[:2] == ["ps", "-q"]:
        if os.environ.get("MOCK_WEB_CONTAINER"):
            print(os.environ["MOCK_WEB_CONTAINER"])
    if "ps" in args and args[-3:] == ["-a", "-q", "backend"]:
        if os.environ.get("MOCK_OLD_BACKEND"):
            print("old-backend")
    if args[:1] == ["inspect"] and "/app/secrets" in args[2]:
        if os.environ.get("MOCK_SECRETS_MOUNT"):
            print("afaghapp_backend_secrets")
        sys.exit(0)
    if args[:1] == ["cp"] and args[1] == "old-backend:/app/secrets/sms-settings.key":
        content = b"fake-key-for-deploy-test"
        with tarfile.open(fileobj=sys.stdout.buffer, mode="w|") as archive:
            info = tarfile.TarInfo("sms-settings.key")
            info.size = len(content)
            archive.addfile(info, io.BytesIO(content))
        sys.exit(0)
    if "run" in args and "--no-deps" in args and "backend" in args and "python" in args:
        assert sys.stdin.buffer.read() == b"fake-key-for-deploy-test"
        if os.environ.get("MOCK_KEY_CONFLICT"):
            sys.exit(1)
    if args[:1] == ["inspect"]:
        own = os.environ.get("MOCK_WEB_CONTAINER") == "own-caddy"
        print(("afaghapp" if own else "another-app")
              if "compose.project" in args[2] else "caddy")
    if "build" in args and os.environ.get("MOCK_FAIL_BUILD"):
        sys.exit(1)
    if "up" in args and os.environ.get("MOCK_FAIL_HEALTH"):
        sys.exit(1)
elif tool == "getent":
    if os.environ.get("MOCK_MISSING_DNS"):
        sys.exit(2)
    print("198.51.100.10 STREAM " + args[-1])
elif tool == "ss" and os.environ.get("MOCK_BUSY_PORT"):
    print("LISTEN 0 4096 0.0.0.0:80 0.0.0.0:*")
'''


class DeploymentTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="afagh-deploy-test-")
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        tools = self.directory / "bin"
        tools.mkdir()
        for name in ("docker", "getent", "ss", "curl"):
            path = tools / name
            path.write_text(MOCK_TOOL)
            path.chmod(0o755)
        self.state = self.directory / "state"
        self.config = self.state / "runtime.conf"
        self.log = self.directory / "commands.jsonl"
        self.environment = {
            key: value for key, value in os.environ.items()
            if key not in ("DOMAIN", "ACME_EMAIL", "DOCKER_HOST")
            and not key.startswith("MOCK_")
        }
        self.environment.update(
            PATH=f"{tools}:{os.environ['PATH']}",
            AFAGH_STATE_DIR=str(self.state),
            MOCK_LOG=str(self.log),
            POSTGRES_PASSWORD="unrelated-shell-password",
            DOCS_PASSWORD="unrelated-shell-docs-password",
            SETUP_TOKEN="unrelated-shell-setup-token",
            SETUP_ALLOWED_IP="203.0.113.99",
            SETUP_OWNER_PASSWORD_HASH="unrelated-shell-hash",
        )

    def run_script(self, *arguments, success=True, **environment):
        result = subprocess.run(
            ["bash", str(SCRIPT), *arguments],
            cwd=self.directory,
            env=self.environment | environment,
            stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=15,
        )
        if success:
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        else:
            self.assertNotEqual(result.returncode, 0)
        return result

    def calls(self):
        return [json.loads(line) for line in self.log.read_text().splitlines()] if self.log.exists() else []

    def launched(self):
        return any("up" in call["args"] or "build" in call["args"] for call in self.calls())

    def values(self):
        return dict(line.split("=", 1) for line in self.config.read_text().splitlines())

    def test_check_does_not_create_keys_or_start_services(self):
        result = self.run_script("--check", "--server-ip", "198.51.100.10")
        self.assertIn("OmidrezaTech@gmail.com", result.stdout)
        self.assertFalse(self.state.exists())
        self.assertFalse(self.launched())
        self.assertTrue(any("config" in call["args"] for call in self.calls()))

    def test_manual_mode_requires_preinstalled_docker(self):
        limited_tools = self.directory / "manual-tools"
        limited_tools.mkdir()
        for name in ("bash", "dirname"):
            (limited_tools / name).symlink_to(shutil.which(name))
        result = self.run_script("--manual", success=False, PATH=str(limited_tools))
        self.assertIn("Docker و افزونهٔ Compose را مطابق DEPLOY-UBUNTU.md", result.stderr)
        self.assertFalse(self.state.exists())
        self.assertFalse(self.launched())

    def test_new_install_then_rerun_preserves_keys_and_permissions(self):
        self.run_script("--domain", "AfaghApp.ir", "--server-ip", "198.51.100.10")
        first = self.values()
        self.assertEqual(first["DOMAIN"], "afaghapp.ir")
        self.assertEqual(first["ACME_EMAIL"], "OmidrezaTech@gmail.com")
        self.assertEqual(len(first["POSTGRES_PASSWORD"]), 64)
        self.assertEqual(len(first["JWT_SECRET"]), 96)
        self.assertRegex(first["DOCS_PASSWORD"], r"^[0-9a-f]{64}$")
        self.assertEqual(first["SETUP_OWNER_PASSWORD_HASH"], "")
        self.assertNotIn("SETUP_TOKEN", first)
        self.assertNotIn("SETUP_ALLOWED_IP", first)
        self.assertEqual(stat.S_IMODE(self.config.stat().st_mode), 0o600)
        self.assertEqual(stat.S_IMODE(self.state.stat().st_mode), 0o700)
        self.run_script(MOCK_EXISTING_DATABASE="1", MOCK_WEB_CONTAINER="own-caddy")
        self.assertEqual(self.values(), first)
        calls = self.calls()
        self.assertFalse(any(call["shell_credentials"] for call in calls))
        self.assertTrue(all(call["cwd"] == str(ROOT) for call in calls))
        tls = [call for call in calls if call["tool"] == "curl"]
        self.assertEqual(len(tls), 4)
        self.assertTrue(all("--resolve" in call["args"] and "-k" not in call["args"] for call in tls))

    def test_owner_verifier_persisted_and_can_be_closed_without_changing_keys(self):
        self.run_script()
        first = self.values()
        verifier = f"pbkdf2_sha256:600000:{'a' * 32}:{'b' * 64}"
        self.config.write_text(self.config.read_text().replace("SETUP_OWNER_PASSWORD_HASH=\n", f"SETUP_OWNER_PASSWORD_HASH={verifier}\n"))
        self.run_script()
        self.assertEqual(self.values(), first | {"SETUP_OWNER_PASSWORD_HASH": verifier})
        self.run_script("--close-setup")
        self.assertEqual(self.values(), first)

    def test_setup_owner_requires_hidden_interactive_input_and_preserves_state(self):
        self.run_script()
        before = self.config.read_bytes()
        self.run_script("--setup-owner", success=False)
        self.assertEqual(self.config.read_bytes(), before)

    def test_invalid_owner_verifier_does_not_replace_existing_runtime(self):
        self.state.mkdir()
        original = f"POSTGRES_PASSWORD={'a' * 64}\nJWT_SECRET={'b' * 96}\nSETUP_OWNER_PASSWORD_HASH=invalid\n"
        self.config.write_text(original)
        self.run_script(success=False)
        self.assertEqual(self.config.read_text(), original)
        self.assertFalse(self.launched())

    def test_wrong_or_missing_dns_stops_before_build(self):
        for environment in ({}, {"MOCK_MISSING_DNS": "1"}):
            with self.subTest(environment=environment):
                self.run_script("--server-ip", "192.0.2.1", success=False, **environment)
                self.assertFalse(self.state.exists())
                self.assertFalse(self.launched())

    def test_occupied_host_port_or_other_container_is_not_stopped(self):
        for environment in ({"MOCK_BUSY_PORT": "1"}, {"MOCK_WEB_CONTAINER": "other-caddy"}):
            with self.subTest(environment=environment):
                self.run_script(success=False, **environment)
                self.assertFalse(self.state.exists())
                self.assertFalse(self.launched())
                self.assertFalse(any("stop" in call["args"] for call in self.calls()))

    def test_existing_database_without_keys_is_not_reinitialized(self):
        self.run_script(success=False, MOCK_EXISTING_DATABASE="1")
        self.assertFalse(self.state.exists())
        self.assertFalse(self.launched())

    def test_check_cannot_be_combined_with_compose_mutations(self):
        self.run_script("--check", "--", "up", "-d", success=False)
        self.assertEqual(self.calls(), [])
        self.assertFalse(self.state.exists())

    def test_invalid_settings_are_rejected_before_docker(self):
        for arguments in (
            ("--domain", "https://afaghapp.ir"),
            ("--domain", "afaghapp.ir/path"),
            ("--domain", "afaghapp.ir."),
            ("--email", "x@example.com\nother config"),
            ("--server-ip", "256.1.2.3"),
            ("--domain",),
        ):
            with self.subTest(arguments=arguments):
                self.run_script(*arguments, success=False)
                self.assertFalse(self.state.exists())
                self.assertEqual(self.calls(), [])

    def test_legacy_configuration_is_read_as_data_and_keys_are_kept(self):
        self.state.mkdir()
        marker = self.directory / "must-not-exist"
        self.config.write_text(
            f"POSTGRES_PASSWORD={'a' * 64}\nJWT_SECRET={'b' * 96}\n"
            f"DOMAIN=afaghapp.ir\nSETUP_TOKEN=invalid-legacy-token\nSETUP_ALLOWED_IP=198.51.100.10\nSERVER_IP=192.0.2.1\ntouch '{marker}'\n"
        )
        self.run_script(MOCK_EXISTING_DATABASE="1")
        self.assertEqual(self.values()["JWT_SECRET"], "b" * 96)
        self.assertEqual(self.values()["POSTGRES_PASSWORD"], "a" * 64)
        self.assertRegex(self.values()["DOCS_PASSWORD"], r"^[0-9a-f]{64}$")
        self.assertEqual(self.values()["SETUP_OWNER_PASSWORD_HASH"], "")
        self.assertNotIn("SETUP_TOKEN", self.values())
        self.assertNotIn("SETUP_ALLOWED_IP", self.values())
        self.assertNotIn("SERVER_IP", self.values())
        self.assertFalse(marker.exists())

    def test_invalid_existing_keys_are_not_replaced(self):
        self.state.mkdir()
        self.config.write_text("DOMAIN=afaghapp.ir\nPOSTGRES_PASSWORD=broken\n")
        original = self.config.read_bytes()
        self.run_script(success=False)
        self.assertEqual(self.config.read_bytes(), original)
        self.assertFalse(self.launched())

    def test_failed_build_keeps_keys_and_does_not_start_services(self):
        self.run_script(success=False, MOCK_FAIL_BUILD="1")
        first = self.values()
        self.assertFalse(any("up" in call["args"] for call in self.calls()))
        self.run_script()
        self.assertEqual(self.values(), first)

    def test_existing_backend_key_migrates_before_recreation(self):
        self.run_script(MOCK_OLD_BACKEND="1")
        calls = [call["args"] for call in self.calls()]
        copied = next(i for i, args in enumerate(calls) if args[:1] == ["cp"])
        migrated = next(i for i, args in enumerate(calls) if "run" in args and "backend" in args and "python" in args)
        started = next(i for i, args in enumerate(calls) if "up" in args)
        self.assertLess(copied, migrated)
        self.assertLess(migrated, started)
        self.assertFalse(list(self.state.glob(".sms-key.*")))

    def test_already_mounted_key_is_not_copied(self):
        self.run_script(MOCK_OLD_BACKEND="1", MOCK_SECRETS_MOUNT="1")
        self.assertFalse(any(call["args"][:1] == ["cp"] for call in self.calls()))

    def test_conflicting_key_stops_before_recreating_backend(self):
        self.run_script(success=False, MOCK_OLD_BACKEND="1", MOCK_KEY_CONFLICT="1")
        self.assertFalse(any("up" in call["args"] for call in self.calls()))
        self.assertFalse(list(self.state.glob(".sms-key.*")))

    def test_unhealthy_stack_does_not_report_https_success(self):
        result = self.run_script(success=False, MOCK_FAIL_HEALTH="1")
        self.assertNotIn("آفاق‌اپ آماده است", result.stdout)
        self.assertFalse(any(call["tool"] == "curl" for call in self.calls()))

    def test_maintenance_does_not_require_working_dns(self):
        self.state.mkdir()
        self.config.write_text(f"POSTGRES_PASSWORD={'a' * 64}\nJWT_SECRET={'b' * 96}\n")
        self.run_script("--", "logs", "--tail=100", "caddy", MOCK_MISSING_DNS="1")
        self.assertEqual(self.calls()[-1]["args"][-3:], ["logs", "--tail=100", "caddy"])
        self.assertFalse(any(call["tool"] == "getent" for call in self.calls()))


if __name__ == "__main__":
    unittest.main(verbosity=2)
