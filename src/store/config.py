"""Store configuration adapter delegating to centralized src.config settings."""

from src.config import settings as root_settings


class _StoreSettingsView:
    """Expose store-compatible settings fields backed by src.config.settings."""

    @property
    def mongo_uri(self) -> str:
        return root_settings.mongodb_uri

    @property
    def google_client_id(self) -> str:
        return getattr(root_settings, "google_client_id", "")


settings = _StoreSettingsView()
