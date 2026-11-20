"""
Development settings.

* DEBUG is on and the browsable API is enabled.
* If DJANGO_SECRET_KEY is not set, a random key is generated once and kept in
  ``backend/.dev_secret_key`` (git-ignored) so it is never committed.
"""
from django.core.management.utils import get_random_secret_key

from .base import *  # noqa: F401,F403
from .base import BASE_DIR, REST_FRAMEWORK, env


def _dev_secret_key() -> str:
    key_file = BASE_DIR / ".dev_secret_key"
    if key_file.exists():
        return key_file.read_text(encoding="utf-8").strip()
    key = get_random_secret_key()
    key_file.write_text(key, encoding="utf-8")
    return key


SECRET_KEY = env("DJANGO_SECRET_KEY", default=None) or _dev_secret_key()
DEBUG = env.bool("DJANGO_DEBUG", default=True)

# Add your LAN IP here (or via the env var) to test the mobile app on a phone.
ALLOWED_HOSTS = env.list("DJANGO_ALLOWED_HOSTS", default=["localhost", "127.0.0.1", "10.0.2.2"])

REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"] = (
    "rest_framework.renderers.JSONRenderer",
    "rest_framework.renderers.BrowsableAPIRenderer",
)

EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
