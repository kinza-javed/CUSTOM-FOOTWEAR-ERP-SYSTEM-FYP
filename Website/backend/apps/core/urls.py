from django.urls import path

from . import views

app_name = "core"

urlpatterns = [
    path("company/", views.CompanyDetailView.as_view(), name="company-detail"),
    path("audit-logs/", views.AuditLogListView.as_view(), name="audit-log-list"),
    path("dashboard/stats/", views.DashboardStatsView.as_view(), name="dashboard-stats"),
]
