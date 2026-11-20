from django.urls import path

from . import views

app_name = "reports"

urlpatterns = [
    path("master/", views.MasterReportView.as_view(), name="master-report"),
    path("sales/", views.SalesAnalyticsView.as_view(), name="sales-analytics"),
    path("product-profitability/", views.ProductProfitabilityView.as_view(), name="product-profitability"),
    path("export/products/", views.ExportProductsView.as_view(), name="export-products"),
    path("export/orders/", views.ExportOrdersView.as_view(), name="export-orders"),
    path("export/contacts/", views.ExportContactsView.as_view(), name="export-contacts"),
    path("export/expenses/", views.ExportExpensesView.as_view(), name="export-expenses"),
    path("export/production/", views.ExportProductionView.as_view(), name="export-production"),
    path("export/statement/<uuid:pk>/", views.ExportStatementView.as_view(), name="export-statement"),
    path("pdf/invoice/<uuid:pk>/", views.InvoicePDFView.as_view(), name="pdf-invoice"),
    path("pdf/inventory/", views.InventoryPDFView.as_view(), name="pdf-inventory"),
    path("pdf/profit-loss/", views.ProfitLossPDFView.as_view(), name="pdf-profit-loss"),
    path("pdf/statement/<uuid:pk>/", views.StatementPDFView.as_view(), name="pdf-statement"),
]
