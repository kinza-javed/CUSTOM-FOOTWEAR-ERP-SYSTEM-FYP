from django.urls import path

from apps.orders.views import PaymentListView

from . import views

app_name = "finance"

urlpatterns = [
    path("payments/", PaymentListView.as_view(), name="payment-list"),
    path("expenses/", views.ExpenseListCreateView.as_view(), name="expense-list"),
    path("expenses/<uuid:pk>/", views.ExpenseDetailView.as_view(), name="expense-detail"),
    path("supplier-purchases/", views.SupplierPurchaseListCreateView.as_view(), name="supplier-purchase-list"),
    path("supplier-purchases/<uuid:pk>/void/", views.SupplierPurchaseVoidView.as_view(), name="supplier-purchase-void"),
    path("supplier-payments/", views.SupplierPaymentListCreateView.as_view(), name="supplier-payment-list"),
    path("supplier-payments/<uuid:pk>/void/", views.SupplierPaymentVoidView.as_view(), name="supplier-payment-void"),
    path("salesman-entries/", views.SalesmanEntryListCreateView.as_view(), name="salesman-entry-list"),
    path("salesman-entries/<uuid:pk>/void/", views.SalesmanEntryVoidView.as_view(), name="salesman-entry-void"),
    path("lending/", views.LendingListCreateView.as_view(), name="lending-list"),
    path("lending/<uuid:pk>/", views.LendingDetailView.as_view(), name="lending-detail"),
    path("lending/<uuid:pk>/repay/", views.LendingRepayView.as_view(), name="lending-repay"),
    path("lending/<uuid:pk>/write-off/", views.LendingWriteOffView.as_view(), name="lending-write-off"),
    path("profit-loss/", views.ProfitLossView.as_view(), name="profit-loss"),
]
