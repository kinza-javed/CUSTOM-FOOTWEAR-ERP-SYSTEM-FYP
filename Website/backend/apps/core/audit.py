"""
Audit trail helpers.

``record()`` writes one immutable AuditLog row. ``AuditedViewMixin`` adds
automatic auditing (and soft delete) to DRF generic views.
"""
import json
from decimal import Decimal

from django.core.serializers.json import DjangoJSONEncoder
from django.db import models
from django.db.models.fields.files import FieldFile
from django.forms.models import model_to_dict

from .models import AuditLog

_SENSITIVE_FIELDS = {"password", "last_login"}


def _client_ip(request):
    if request is None:
        return None
    return request.META.get("REMOTE_ADDR") or None


def snapshot(instance):
    """Return a JSON-safe dict of the instance's concrete field values."""
    if instance is None:
        return None
    data = model_to_dict(instance, fields=[f.name for f in instance._meta.concrete_fields])
    clean = {}
    for key, value in data.items():
        if key in _SENSITIVE_FIELDS:
            continue
        if isinstance(value, models.Model):
            value = value.pk
        if isinstance(value, FieldFile):
            value = value.name or None
        if isinstance(value, Decimal):
            value = str(value)
        clean[key] = value
    return json.loads(json.dumps(clean, cls=DjangoJSONEncoder))


def record(request, action, instance=None, *, model_name=None, object_id=None, old=None, new=None):
    user = getattr(request, "user", None) if request is not None else None
    AuditLog.objects.create(
        user=user if (user is not None and user.is_authenticated) else None,
        action=action,
        model_name=model_name or (instance._meta.label if instance is not None else ""),
        object_id=str(object_id if object_id is not None else getattr(instance, "pk", "") or ""),
        old_values=old,
        new_values=new,
        ip_address=_client_ip(request),
        user_agent=(request.META.get("HTTP_USER_AGENT", "")[:500] if request is not None else ""),
    )


class AuditedViewMixin:
    """
    Generic-view mixin: audits create/update and turns DELETE into a soft delete
    (``is_active = False``) for models that support it.
    """

    def perform_create(self, serializer):
        instance = serializer.save()
        record(self.request, "CREATE", instance, new=snapshot(instance))

    def perform_update(self, serializer):
        old = snapshot(serializer.instance)
        instance = serializer.save()
        record(self.request, "UPDATE", instance, old=old, new=snapshot(instance))

    def perform_destroy(self, instance):
        old = snapshot(instance)
        if hasattr(instance, "is_active"):
            instance.is_active = False
            instance.save()
        else:
            instance.delete()
        record(self.request, "DELETE", instance, old=old)
