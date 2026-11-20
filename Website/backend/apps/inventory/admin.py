"""
Admin is for inspection and master-data fixes only. Stock levels change
exclusively through the API services so every change is logged.
"""
from django.contrib import admin

from .models import (
    InventoryMovement,
    Product,
    ProductCategory,
    ProductImage,
    ProductVariant,
    RawMaterial,
    ShipmentBatch,
    ShipmentItem,
)


@admin.register(ProductCategory)
class ProductCategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "display_order", "is_active", "created_at")
    list_filter = ("is_active",)


class VariantInline(admin.TabularInline):
    model = ProductVariant
    extra = 0
    fields = ("size", "color", "shoe_model", "sku", "stock_pk", "stock_transit", "stock_ksa", "is_active")
    readonly_fields = ("sku", "stock_pk", "stock_transit", "stock_ksa")
    can_delete = False


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ("name", "sku_prefix", "category", "wholesale_price", "total_stock", "is_active")
    list_filter = ("category", "is_active")
    search_fields = ("name", "sku_prefix")
    inlines = [VariantInline]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(ProductVariant)
class ProductVariantAdmin(admin.ModelAdmin):
    list_display = ("sku", "product", "size", "color", "stock_pk", "stock_transit", "stock_ksa", "is_active")
    list_filter = ("product__category", "is_active")
    search_fields = ("sku", "product__name")
    readonly_fields = ("sku", "stock_pk", "stock_transit", "stock_ksa")

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(InventoryMovement)
class InventoryMovementAdmin(admin.ModelAdmin):
    list_display = ("created_at", "variant", "movement_type", "location", "quantity", "stock_before", "stock_after")
    list_filter = ("movement_type", "location")
    search_fields = ("variant__sku", "reference_id")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(RawMaterial)
class RawMaterialAdmin(admin.ModelAdmin):
    list_display = ("name", "unit", "unit_cost", "current_stock", "supplier_name", "is_active")
    search_fields = ("name",)


@admin.register(ProductImage)
class ProductImageAdmin(admin.ModelAdmin):
    list_display = ("product", "is_primary", "display_order", "angle")


class ShipmentItemInline(admin.TabularInline):
    model = ShipmentItem
    extra = 0
    readonly_fields = ("variant", "quantity_dozens", "quantity_sold_in_transit")
    can_delete = False

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(ShipmentBatch)
class ShipmentBatchAdmin(admin.ModelAdmin):
    list_display = ("batch_number", "status", "departure_date", "arrival_date", "shipment_cost_per_dozen_sar")
    list_filter = ("status",)
    readonly_fields = ("batch_number", "status", "shipment_cost_per_dozen_sar", "departure_date", "arrival_date",
                       "created_by")
    inlines = [ShipmentItemInline]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
