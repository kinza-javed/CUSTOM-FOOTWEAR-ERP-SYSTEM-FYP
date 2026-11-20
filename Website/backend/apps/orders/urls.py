from django.urls import path

from . import views

app_name = "orders"

urlpatterns = [
    path("", views.OrderListView.as_view(), name="order-list"),
    path("create/", views.OrderCreateView.as_view(), name="order-create"),
    path("preview-allocation/", views.AllocationPreviewView.as_view(), name="order-preview-allocation"),
    path("stats/", views.OrderStatsView.as_view(), name="order-stats"),
    path("payments/", views.PaymentListView.as_view(), name="payment-list"),
    path("payments/<uuid:pk>/void/", views.PaymentVoidView.as_view(), name="payment-void"),
    path("<uuid:pk>/", views.OrderDetailView.as_view(), name="order-detail"),
    path("<uuid:pk>/status/", views.OrderStatusUpdateView.as_view(), name="order-status"),
    path("<uuid:pk>/payments/", views.OrderPaymentCreateView.as_view(), name="order-payment"),
]
