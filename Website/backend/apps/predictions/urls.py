from django.urls import path

from . import views

app_name = "predictions"

urlpatterns = [
    path("forecast/", views.DemandForecastView.as_view(), name="forecast"),
    path("trust/", views.TrustScoreView.as_view(), name="trust"),
    path("market/", views.MarketInsightListCreateView.as_view(), name="market-list"),
    path("market/<uuid:pk>/", views.MarketInsightDetailView.as_view(), name="market-detail"),
]
