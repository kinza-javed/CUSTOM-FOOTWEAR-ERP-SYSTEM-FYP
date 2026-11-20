from datetime import timedelta

from django.db.models import Sum
from django.utils import timezone
from rest_framework import generics
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.finance.profit_loss import profit_and_loss
from apps.inventory.models import InventoryMovement, Product, ProductVariant, ShipmentBatch
from apps.orders.models import Order, OrderStatus
from apps.production.models import ProductionLog

from . import audit
from .models import AuditLog, Company
from .serializers import AuditLogSerializer, CompanySerializer

REVENUE_STATUSES = (OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.SHIPPED, OrderStatus.DELIVERED)


class CompanyDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = CompanySerializer
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return Company.objects.get_solo()

    def perform_update(self, serializer):
        old = audit.snapshot(serializer.instance)
        company = serializer.save()
        audit.record(self.request, "UPDATE", company, old=old, new=audit.snapshot(company))


class AuditLogListView(generics.ListAPIView):
    serializer_class = AuditLogSerializer
    filterset_fields = ["action", "model_name", "user"]
    search_fields = ["model_name", "object_id", "user__email"]
    ordering_fields = ["timestamp"]

    def get_queryset(self):
        return AuditLog.objects.select_related("user").all()


class DashboardStatsView(APIView):
    """Live KPIs for the dashboard, all computed from stored records."""

    def get(self, request):
        today = timezone.localdate()
        month_start = today - timedelta(days=29)

        variants = ProductVariant.objects.filter(is_active=True, product__is_active=True)
        stock = variants.aggregate(pk=Sum("stock_pk"), transit=Sum("stock_transit"), ksa=Sum("stock_ksa"))
        stock = {k: v or 0 for k, v in stock.items()}
        low_stock = []
        for p in Product.objects.filter(is_active=True).prefetch_related("variants"):
            total = sum(v.stock_quantity for v in p.variants.all() if v.is_active)
            if total <= p.min_stock_threshold:
                low_stock.append({"id": str(p.pk), "name": p.name, "stock": total, "threshold": p.min_stock_threshold})
        low_stock.sort(key=lambda r: r["stock"])

        orders = Order.objects.filter(is_active=True, status__in=REVENUE_STATUSES)
        totals = orders.aggregate(billed=Sum("total_amount"), paid=Sum("amount_paid"))
        month_orders = orders.filter(order_date__gte=month_start)
        month_totals = month_orders.aggregate(billed=Sum("total_amount"))

        pl = profit_and_loss(month_start, today)

        recent = []
        for o in Order.objects.filter(is_active=True).order_by("-created_at")[:5]:
            recent.append({"type": "invoice", "title": f"Invoice {o.order_number}",
                           "detail": f"{o.buyer_name} · {o.get_status_display()}",
                           "amount": float(o.total_amount), "currency": o.currency, "time": o.created_at.isoformat(),
                           "link": f"/dashboard/sales/invoice/{o.pk}"})
        for log in ProductionLog.objects.filter(is_active=True).select_related(
                "worker", "operation", "product_variant__product").order_by("-created_at")[:5]:
            recent.append({"type": "production", "title": f"{log.operation.name} · {log.quantity_dozens} dz",
                           "detail": f"{log.worker.full_name} · {log.product_variant.product.name}",
                           "amount": float(log.total_earned), "currency": "PKR", "time": log.created_at.isoformat(),
                           "link": f"/dashboard/production/worker/{log.worker_id}"})
        for mv in InventoryMovement.objects.select_related("variant__product").order_by("-created_at")[:5]:
            recent.append({"type": "stock", "title": mv.get_movement_type_display(),
                           "detail": f"{mv.variant.product.name} ({mv.variant.sku}) · {mv.get_location_display()}",
                           "amount": mv.quantity, "currency": "dz", "time": mv.created_at.isoformat(),
                           "link": f"/dashboard/inventory/product/{mv.variant.product_id}"})
        recent.sort(key=lambda r: r["time"], reverse=True)

        return Response({
            "inventory": {
                "total_products": Product.objects.filter(is_active=True).count(),
                "total_variants": variants.count(),
                "stock_pk": stock["pk"], "stock_transit": stock["transit"], "stock_ksa": stock["ksa"],
                "total_stock": stock["pk"] + stock["transit"] + stock["ksa"],
                "low_stock_count": len(low_stock),
                "low_stock_items": low_stock[:5],
                "shipments_in_transit": ShipmentBatch.objects.filter(status="IN_TRANSIT").count(),
            },
            "sales": {
                "currency": "SAR",
                "total_billed": float(totals["billed"] or 0),
                "total_received": float(totals["paid"] or 0),
                "outstanding": float((totals["billed"] or 0) - (totals["paid"] or 0)),
                "last_30_days_billed": float(month_totals["billed"] or 0),
                "last_30_days_invoices": month_orders.count(),
                "overdue_invoices": orders.filter(due_date__lt=today, payment_status__in=["UNPAID", "PARTIAL"]).count(),
            },
            "profit_last_30_days": {
                "rate_configured": pl["rate_configured"],
                "revenue_pkr": pl["revenue_pkr"],
                "total_costs_pkr": pl["total_costs_pkr"],
                "net_profit_pkr": pl["net_profit_pkr"],
            },
            "recent_activity": recent[:10],
        })
