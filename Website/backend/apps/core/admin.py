from django.contrib import admin

from .models import AuditLog, Company


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display = ('name', 'owner_name', 'email', 'phone', 'currency_primary')
    readonly_fields = ('id', 'created_at', 'updated_at', 'version')


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ('timestamp', 'user', 'action', 'model_name', 'object_id')
    list_filter = ('action', 'model_name', 'timestamp')
    search_fields = ('model_name', 'object_id', 'user__email')
    readonly_fields = ('timestamp', 'user', 'action', 'model_name', 'object_id',
                       'old_values', 'new_values', 'ip_address', 'user_agent')
    date_hierarchy = 'timestamp'

    def has_add_permission(self, request):
        return False  # Audit logs are system-generated only

    def has_change_permission(self, request, obj=None):
        return False  # Immutable

    def has_delete_permission(self, request, obj=None):
        return False  # Immutable
