"""Authentication, authorisation and security behaviour."""
import pytest
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.models import AuditLog

from .conftest import PASSWORD

pytestmark = pytest.mark.django_db

BUSINESS_ENDPOINTS = [
    "/api/v1/core/dashboard/stats/",
    "/api/v1/core/company/",
    "/api/v1/inventory/products/",
    "/api/v1/orders/",
    "/api/v1/finance/profit-loss/",
    "/api/v1/records/contacts/",
    "/api/v1/production/logs/",
    "/api/v1/reports/master/",
    "/api/v1/predictions/forecast/",
    "/api/v1/auth/users/",
]


def test_login_returns_tokens_and_profile(api, owner):
    r = api.post("/api/v1/auth/login/", {"email": "OWNER@example.com ", "password": PASSWORD}, format="json")
    assert r.status_code == 200
    assert {"access", "refresh", "user"} <= set(r.data)
    assert r.data["user"]["role"] == "OWNER"
    assert AuditLog.objects.filter(action="LOGIN", user=owner).exists()


def test_login_wrong_password_is_generic(api, owner):
    r = api.post("/api/v1/auth/login/", {"email": "owner@example.com", "password": "nope"}, format="json")
    assert r.status_code == 401
    assert r.data["detail"] == "Invalid email or password."


def test_inactive_user_cannot_login(api, owner):
    owner.is_active = False
    owner.save()
    r = api.post("/api/v1/auth/login/", {"email": "owner@example.com", "password": PASSWORD}, format="json")
    assert r.status_code == 401


@pytest.mark.parametrize("url", BUSINESS_ENDPOINTS)
def test_anonymous_is_rejected(api, url):
    assert api.get(url).status_code == 401


@pytest.mark.parametrize("url", BUSINESS_ENDPOINTS)
def test_non_management_roles_cannot_read_business_data(client_as, worker_user, url):
    assert client_as(worker_user).get(url).status_code == 403


def test_worker_can_read_own_profile(client_as, worker_user):
    r = client_as(worker_user).get("/api/v1/auth/profile/")
    assert r.status_code == 200
    assert r.data["email"] == "worker@example.com"


def test_profile_cannot_escalate_role(client_as, worker_user):
    api = client_as(worker_user)
    r = api.patch("/api/v1/auth/profile/", {"role": "ADMIN", "first_name": "W"}, format="json")
    assert r.status_code == 200
    worker_user.refresh_from_db()
    assert worker_user.role == "WORKER"
    assert worker_user.first_name == "W"


def test_owner_cannot_grant_admin_role(owner_api, worker_user):
    r = owner_api.patch(f"/api/v1/auth/users/{worker_user.pk}/", {"role": "ADMIN"}, format="json")
    assert r.status_code == 400
    worker_user.refresh_from_db()
    assert worker_user.role == "WORKER"


def test_owner_cannot_modify_admin_account(owner_api, admin_user):
    r = owner_api.patch(f"/api/v1/auth/users/{admin_user.pk}/", {"first_name": "Hacked"}, format="json")
    assert r.status_code == 400
    r = owner_api.delete(f"/api/v1/auth/users/{admin_user.pk}/")
    assert r.status_code == 403


def test_user_cannot_deactivate_self(owner_api, owner):
    assert owner_api.delete(f"/api/v1/auth/users/{owner.pk}/").status_code == 400
    assert owner_api.patch(f"/api/v1/auth/users/{owner.pk}/", {"is_active": False}, format="json").status_code == 400


def test_delete_user_deactivates_instead(owner_api, worker_user):
    assert owner_api.delete(f"/api/v1/auth/users/{worker_user.pk}/").status_code == 204
    worker_user.refresh_from_db()
    assert worker_user.is_active is False


def test_create_user_enforces_password_policy(owner_api):
    weak = {"email": "new@example.com", "first_name": "New", "role": "SALESMAN",
            "password": "12345678", "confirm_password": "12345678"}
    assert owner_api.post("/api/v1/auth/users/", weak, format="json").status_code == 400
    strong = {**weak, "password": PASSWORD, "confirm_password": PASSWORD}
    r = owner_api.post("/api/v1/auth/users/", strong, format="json")
    assert r.status_code == 201
    assert "password" not in r.data
    assert User.objects.get(email="new@example.com").check_password(PASSWORD)


def test_create_user_rejects_duplicate_email_case_insensitive(owner_api, owner):
    data = {"email": "Owner@Example.com", "first_name": "Dup", "role": "OWNER",
            "password": PASSWORD, "confirm_password": PASSWORD}
    assert owner_api.post("/api/v1/auth/users/", data, format="json").status_code == 400


def test_change_password_revokes_refresh_tokens(api, owner):
    login = api.post("/api/v1/auth/login/", {"email": "owner@example.com", "password": PASSWORD}, format="json")
    refresh = login.data["refresh"]
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
    r = api.post("/api/v1/auth/change-password/", {"old_password": PASSWORD, "new_password": "An0ther-Str0ng-Pass!"},
                 format="json")
    assert r.status_code == 200
    r = APIClient().post("/api/v1/auth/refresh/", {"refresh": refresh}, format="json")
    assert r.status_code == 401


def test_logout_blacklists_refresh_token(api, owner):
    login = api.post("/api/v1/auth/login/", {"email": "owner@example.com", "password": PASSWORD}, format="json")
    api.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
    assert api.post("/api/v1/auth/logout/", {"refresh": login.data["refresh"]}, format="json").status_code == 205
    r = APIClient().post("/api/v1/auth/refresh/", {"refresh": login.data["refresh"]}, format="json")
    assert r.status_code == 401


def test_login_is_rate_limited(api, owner, settings):
    from rest_framework.settings import api_settings  # noqa: F401
    cache.clear()
    with override_settings(REST_FRAMEWORK={**settings.REST_FRAMEWORK,
                                           "DEFAULT_THROTTLE_RATES": {"login": "3/minute", "anon": "100/minute",
                                                                      "user": "100/minute"}}):
        from rest_framework.throttling import ScopedRateThrottle
        ScopedRateThrottle.THROTTLE_RATES = {"login": "3/minute"}
        try:
            codes = [api.post("/api/v1/auth/login/", {"email": "owner@example.com", "password": "bad"},
                              format="json").status_code for _ in range(5)]
        finally:
            from rest_framework.settings import api_settings as s
            ScopedRateThrottle.THROTTLE_RATES = s.DEFAULT_THROTTLE_RATES
    assert codes[:3] == [401, 401, 401]
    assert codes[-1] == 429


def test_error_format_has_detail(owner_api):
    r = owner_api.post("/api/v1/inventory/categories/", {}, format="json")
    assert r.status_code == 400
    assert "detail" in r.data and "errors" in r.data


def test_health_endpoint_is_public(api):
    assert api.get("/api/health/").json() == {"status": "ok"}


def test_missing_record_message_does_not_leak_model_names(owner_api):
    res = owner_api.get("/api/v1/orders/00000000-0000-0000-0000-000000000000/")
    assert res.status_code == 404
    assert res.json() == {"detail": "The record was not found."}
