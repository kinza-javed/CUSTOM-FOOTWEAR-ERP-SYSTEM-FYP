"""Settings used by the automated test-suite (pytest)."""
from .base import *  # noqa: F401,F403
from .base import REST_FRAMEWORK, env

SECRET_KEY = "test-only-secret-key-not-used-anywhere-else-0123456789abcdef"  # noqa: S105
DEBUG = False
ALLOWED_HOSTS = ["testserver", "localhost"]
# In-memory SQLite by default; set TEST_DATABASE_URL (e.g. postgres://user:pass@localhost/erp_test)
# to run the same suite against PostgreSQL, as CI does.
DATABASES = {"default": env.db("TEST_DATABASE_URL", default="sqlite://:memory:")}
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]  # fast hashing in tests only

# Throttling would make tests order-dependent; a dedicated test re-enables it.
REST_FRAMEWORK = {**REST_FRAMEWORK, "DEFAULT_THROTTLE_CLASSES": ()}
