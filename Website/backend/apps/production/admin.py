from django.contrib import admin

from .models import ProductionLog, ProductionOperation, UpperTrackingPool, WorkerPayment


@admin.register(ProductionOperation)
class ProductionOperationAdmin(admin.ModelAdmin):
    list_display = ("name", "sequence", "default_rate_per_dozen", "is_upper_creator", "is_upper_consumer",
                    "is_final_step", "is_active")
    search_fields = ("name",)


class ReadOnlyAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(ProductionLog)
class ProductionLogAdmin(ReadOnlyAdmin):
    list_display = ("date", "worker", "operation", "product_variant", "quantity_dozens", "rate_per_dozen",
                    "total_earned", "is_active")
    list_filter = ("operation", "is_active")
    search_fields = ("worker__full_name", "product_variant__sku")
    date_hierarchy = "date"


@admin.register(WorkerPayment)
class WorkerPaymentAdmin(ReadOnlyAdmin):
    list_display = ("date", "worker", "amount", "is_advance", "is_active")
    list_filter = ("is_advance", "is_active")


@admin.register(UpperTrackingPool)
class UpperTrackingPoolAdmin(ReadOnlyAdmin):
    list_display = ("product", "available_dozens", "updated_at")
