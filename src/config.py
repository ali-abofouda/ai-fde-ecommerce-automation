"""Centralized typed configuration loaded from environment variables and .env."""

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

load_dotenv()


class Settings(BaseSettings):
    """Application settings for the AI FDE E-Commerce platform."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_env: str = "development"
    log_level: str = "INFO"

    # LLM Providers & Models (customized via .env)
    groq_api_key: str = ""
    google_api_key: str = ""
    groq_model: str = "openai/gpt-oss-120b"
    groq_fallback_model: str = "openai/gpt-oss-20b"
    groq_guard_model: str = "meta-llama/llama-prompt-guard-2-86m"
    gemini_fallback_model: str = "gemini-2.5-flash"

    # MongoDB
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db_name: str = "ecommerce_db"

    # Legacy Integration
    legacy_api_base_url: str = "http://localhost:8000"

    # Observability (LangSmith)
    langsmith_tracing: bool = False
    langsmith_api_key: str = ""
    langsmith_project: str = "ai-fde-ecommerce"


settings = Settings()
