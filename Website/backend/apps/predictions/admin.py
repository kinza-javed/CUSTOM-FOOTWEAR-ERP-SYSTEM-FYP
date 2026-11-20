from django.contrib import admin

from .models import MarketInsight


@admin.register(MarketInsight)
class MarketInsightAdmin(admin.ModelAdmin):
    list_display = ("title", "insight_type", "impact_percentage", "date_identified", "is_active")
    list_filter = ("insight_type", "is_active")
    search_fields = ("title", "description")
