from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.audit import AuditedViewMixin

from . import analytics
from .models import MarketInsight
from .serializers import MarketInsightSerializer


class DemandForecastView(APIView):
    """GET ?months=6 — per-product forecast for the next 30 days from sales history."""

    def get(self, request):
        try:
            months = int(request.query_params.get("months", 6))
        except ValueError:
            raise ValidationError({"months": "Must be a whole number."})
        return Response(analytics.demand_forecast(months))


class TrustScoreView(APIView):
    def get(self, request):
        return Response(analytics.trust_scores())


class MarketInsightListCreateView(AuditedViewMixin, generics.ListCreateAPIView):
    serializer_class = MarketInsightSerializer
    queryset = MarketInsight.objects.filter(is_active=True)
    filterset_fields = ["insight_type"]
    search_fields = ["title", "description"]


class MarketInsightDetailView(AuditedViewMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = MarketInsightSerializer
    queryset = MarketInsight.objects.filter(is_active=True)
    http_method_names = ["get", "patch", "delete", "head", "options"]
