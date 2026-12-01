"""Static verification tests for Phase 5 Docker and compose configuration."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_dockerignore_excludes_secrets_and_reference_dirs() -> None:
    content = (ROOT / ".dockerignore").read_text(encoding="utf-8")
    for pattern in (".env", ".venv/", "Full Code from Course/", "legacy_system/", "tests/"):
        assert pattern in content


def test_dockerfile_uses_multistage_non_root_and_healthcheck() -> None:
    content = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    assert "AS builder" in content
    assert "AS runtime" in content
    assert "USER appuser" in content
    assert "HEALTHCHECK" in content
    assert "src.main:app" in content


def test_docker_compose_wires_env_file_and_port_8000() -> None:
    content = (ROOT / "docker-compose.yml").read_text(encoding="utf-8")
    assert "8000:8000" in content
    assert ".env" in content
    assert "local-db" in content
