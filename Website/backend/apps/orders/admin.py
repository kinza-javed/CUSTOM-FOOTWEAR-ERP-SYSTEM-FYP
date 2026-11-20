from django.contrib import admin

from .models import Order, OrderItem, OrderStatusHistory


class ReadOnlyInline(admin.TabularInline):
    extra = 0
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False


class OrderItemInline(ReadOnlyInline):
    model = OrderItem


class StatusHistoryInline(ReadOnlyInline):
    model = OrderStatusHistory


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    """Invoices are created and changed through the API so stock and payments stay consistent."""

    list_display = ("order_number", "buyer_name", "order_date", "status", "payment_status", "total_amount",
                    "amount_paid", "smart_skip_applied")
    list_filter = ("status", "payment_status", "smart_skip_applied")
    search_fields = ("order_number", "buyer_name")
    inlines = [OrderItemInline, StatusHistoryInline]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
