from django.urls import path

from . import views

app_name = "production"

urlpatterns = [
    path("operations/", views.ProductionOperationListCreate.as_view(), name="operation-list"),
    path("operations/<uuid:pk>/", views.ProductionOperationDetail.as_view(), name="operation-detail"),
    path("logs/", views.ProductionLogListCreate.as_view(), name="log-list"),
    path("logs/<int:pk>/", views.ProductionLogDetail.as_view(), name="log-detail"),
    path("logs/<int:pk>/void/", views.ProductionLogVoid.as_view(), name="log-void"),
    path("payments/", views.WorkerPaymentListCreate.as_view(), name="payment-list"),
    path("payments/<int:pk>/void/", views.WorkerPaymentVoid.as_view(), name="payment-void"),
    path("upper-pools/", views.UpperPoolList.as_view(), name="upper-pool-list"),
]
