from django.contrib import admin

from .models import Expense, LendingRecord, Payment, SalesmanLedgerEntry, SupplierPayment, SupplierPurchase


class ReadOnlyAdmin(admin.ModelAdmin):
    """Financial transactions are immutable here; void them through the application instead."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Payment)
class PaymentAdmin(ReadOnlyAdmin):
    list_display = ("order", "amount", "payment_method", "payment_date", "is_active")
    list_filter = ("payment_method", "is_active")


@admin.register(Expense)
class ExpenseAdmin(ReadOnlyAdmin):
    list_display = ("title", "category", "amount", "currency", "expense_date", "is_active")
    list_filter = ("category", "currency", "is_active")


@admin.register(SupplierPurchase)
class SupplierPurchaseAdmin(ReadOnlyAdmin):
    list_display = ("supplier", "description", "amount", "purchase_date", "is_active")


@admin.register(SupplierPayment)
class SupplierPaymentAdmin(ReadOnlyAdmin):
    list_display = ("supplier", "amount", "payment_date", "is_active")


@admin.register(SalesmanLedgerEntry)
class SalesmanLedgerEntryAdmin(ReadOnlyAdmin):
    list_display = ("salesman", "entry_type", "amount", "entry_date", "salary_month", "is_active")
    list_filter = ("entry_type", "is_active")


@admin.register(LendingRecord)
class LendingRecordAdmin(ReadOnlyAdmin):
    list_display = ("buyer_name", "total_amount", "currency", "amount_repaid", "status", "lending_date")
    list_filter = ("status",)
