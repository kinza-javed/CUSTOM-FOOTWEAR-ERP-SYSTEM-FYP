from rest_framework import serializers

from .models import MarketInsight


class MarketInsightSerializer(serializers.ModelSerializer):
    type_display = serializers.CharField(source="get_insight_type_display", read_only=True)

    class Meta:
        model = MarketInsight
        fields = ("id", "insight_type", "type_display", "title", "description", "impact_percentage",
                  "affected_categories", "date_identified", "source", "created_at")
        read_only_fields = ("id", "created_at")

    def validate_affected_categories(self, value):
        if not isinstance(value, list) or not all(isinstance(v, str) and len(v) <= 100 for v in value):
            raise serializers.ValidationError("Provide a list of category names.")
        return value[:50]

    def validate_impact_percentage(self, value):
        if not -100 <= value <= 1000:
            raise serializers.ValidationError("Use a value between -100 and 1000.")
        return value
