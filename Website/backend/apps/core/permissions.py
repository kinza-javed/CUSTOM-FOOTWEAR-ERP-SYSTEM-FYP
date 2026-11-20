"""
Role-based permissions.

The SRS defines the business owner (Admin) as the only direct operator of the
ERP. Accounts with the OWNER or ADMIN role are "management" and may use every
business endpoint. Other roles (WORKER, SALESMAN, BUYER) exist for future
portals; they can sign in and manage their own profile but cannot read or
change business data.
"""
from rest_framework.permissions import BasePermission

MANAGEMENT_ROLES = frozenset({"OWNER", "ADMIN"})


def is_management(user) -> bool:
    return bool(user and user.is_authenticated and user.is_active and user.role in MANAGEMENT_ROLES)


class IsManagement(BasePermission):
    message = "Only the business owner or an administrator can access this resource."

    def has_permission(self, request, view):
        return is_management(request.user)


class IsSystemAdmin(BasePermission):
    message = "Only a system administrator can perform this action."

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.is_active and user.role == "ADMIN")
