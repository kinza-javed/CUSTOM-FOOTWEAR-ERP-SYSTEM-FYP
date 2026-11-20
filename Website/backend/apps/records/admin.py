from django.contrib import admin

from .models import BusinessContact, ContactActivity


@admin.register(BusinessContact)
class BusinessContactAdmin(admin.ModelAdmin):
    list_display = ("full_name", "contact_type", "phone_primary", "city", "is_active")
    list_filter = ("contact_type", "is_active")
    search_fields = ("full_name", "phone_primary", "company_name")

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(ContactActivity)
class ContactActivityAdmin(admin.ModelAdmin):
    list_display = ("contact", "activity_type", "title", "timestamp")
    list_filter = ("activity_type",)
