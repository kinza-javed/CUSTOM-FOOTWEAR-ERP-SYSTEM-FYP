from django.urls import path

from . import views

app_name = "inventory"

urlpatterns = [
    path("categories/", views.CategoryListCreateView.as_view(), name="category-list"),
    path("categories/<uuid:pk>/", views.CategoryDetailView.as_view(), name="category-detail"),
    path("products/", views.ProductListCreateView.as_view(), name="product-list"),
    path("products/<uuid:pk>/", views.ProductDetailView.as_view(), name="product-detail"),
    path("variants/", views.VariantListCreateView.as_view(), name="variant-list"),
    path("variants/<uuid:pk>/", views.VariantDetailView.as_view(), name="variant-detail"),
    path("variants/<uuid:pk>/adjust-stock/", views.StockAdjustmentView.as_view(), name="stock-adjust"),
    path("movements/", views.MovementListView.as_view(), name="movement-list"),
    path("materials/", views.RawMaterialListCreateView.as_view(), name="material-list"),
    path("materials/<uuid:pk>/", views.RawMaterialDetailView.as_view(), name="material-detail"),
    path("stats/", views.InventoryStatsView.as_view(), name="inventory-stats"),
    path("low-stock/", views.LowStockAlertView.as_view(), name="low-stock"),
    path("shipments/", views.ShipmentBatchListCreateView.as_view(), name="shipment-list"),
    path("shipments/<uuid:pk>/", views.ShipmentDetailView.as_view(), name="shipment-detail"),
    path("shipments/<uuid:pk>/arrive/", views.ShipmentArriveView.as_view(), name="shipment-arrive"),
]
