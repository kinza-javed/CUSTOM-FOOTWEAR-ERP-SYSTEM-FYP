"""
Root URL configuration. Every API endpoint is versioned under /api/v1/.
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.db import connection
from django.http import JsonResponse
from django.urls import include, path


def health(_request):
    """Liveness/readiness probe used by Docker and the mobile app's connection check."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
        return JsonResponse({"status": "ok"})
    except Exception:  # pragma: no cover - only when the database is down
        return JsonResponse({"status": "database unavailable"}, status=503)


urlpatterns = [
    path(settings.ADMIN_URL, admin.site.urls),
    path("api/health/", health, name="health"),
    path("api/v1/auth/", include("apps.accounts.urls")),
    path("api/v1/core/", include("apps.core.urls")),
    path("api/v1/inventory/", include("apps.inventory.urls")),
    path("api/v1/orders/", include("apps.orders.urls")),
    path("api/v1/finance/", include("apps.finance.urls")),
    path("api/v1/records/", include("apps.records.urls")),
    path("api/v1/production/", include("apps.production.urls")),
    path("api/v1/reports/", include("apps.reports.urls")),
    path("api/v1/predictions/", include("apps.predictions.urls")),
]

admin.site.site_header = "Footwear ERP administration"
admin.site.site_title = "Footwear ERP admin"

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
