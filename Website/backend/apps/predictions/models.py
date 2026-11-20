"""
PREDICTIONS MODELS

Forecasts and buyer trust scores are calculated on demand from real sales
and payment history (see ``analytics.py``), so they are not stored.

``MarketInsight`` holds notes the owner enters about outside events
(regulation, competitor prices, seasons). Nothing is generated automatically.
"""
from django.db import models

from apps.core.models import TimeStampedModel


class MarketInsight(TimeStampedModel):
    class InsightType(models.TextChoices):
        GOVERNMENT = "GOVERNMENT", "Government / Regulation"
        COMPETITOR = "COMPETITOR", "Competitor"
        EVENT = "EVENT", "Season / Event"
        SUPPLY_CHAIN = "SUPPLY_CHAIN", "Supply chain"

    insight_type = models.CharField(max_length=50, choices=InsightType.choices)
    title = models.CharField(max_length=255)
    description = models.TextField()
    impact_percentage = models.FloatField(default=0.0, help_text="Owner's estimate of the effect on demand (%)")
    affected_categories = models.JSONField(default=list, blank=True)
    date_identified = models.DateField()
    source = models.CharField(max_length=255, blank=True, help_text="Where this information came from")

    class Meta:
        ordering = ["-date_identified", "-created_at"]

    def __str__(self):
        return self.title
