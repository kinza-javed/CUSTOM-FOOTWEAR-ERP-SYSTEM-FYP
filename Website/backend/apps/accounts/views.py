from django.contrib.auth.signals import user_logged_in
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.core import audit
from apps.core.permissions import IsManagement

from .models import User
from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    LogoutSerializer,
    ProfileSerializer,
    UserCreateSerializer,
    UserSerializer,
)


class LoginView(TokenObtainPairView):
    """POST email + password → access/refresh JWT and the user profile."""

    serializer_class = LoginSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            user = User.objects.get(pk=response.data["user"]["id"])
            user_logged_in.send(sender=User, request=request, user=user)
            request.user = user
            audit.record(request, "LOGIN", user)
        return response


class RefreshTokenView(TokenRefreshView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "login"


class LogoutView(APIView):
    """POST the refresh token to revoke it."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token = RefreshToken(serializer.validated_data["refresh"])
            if str(token.get("user_id")) != str(request.user.pk):
                return Response({"detail": "Token does not belong to this user."}, status=status.HTTP_400_BAD_REQUEST)
            token.blacklist()
        except TokenError:
            pass  # already expired or revoked: the session is over either way
        audit.record(request, "LOGOUT", request.user)
        return Response(status=status.HTTP_205_RESET_CONTENT)


class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = ProfileSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self):
        return self.request.user


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = request.user
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        # Sign out every other session by revoking all outstanding refresh tokens.
        for token in OutstandingToken.objects.filter(user=user):
            BlacklistedToken.objects.get_or_create(token=token)
        audit.record(request, "UPDATE", user, new={"password": "changed"})
        return Response({"detail": "Password changed. Please sign in again."})


class UserListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsManagement]
    queryset = User.objects.all().order_by("first_name", "last_name")
    filterset_fields = ["role", "is_active"]
    search_fields = ["email", "first_name", "last_name"]

    def get_serializer_class(self):
        return UserCreateSerializer if self.request.method == "POST" else UserSerializer

    def perform_create(self, serializer):
        user = serializer.save()
        audit.record(self.request, "CREATE", user, new=audit.snapshot(user))


class UserDetailView(generics.RetrieveUpdateDestroyAPIView):
    """Users are never hard-deleted; DELETE deactivates the account."""

    permission_classes = [IsManagement]
    queryset = User.objects.all()
    serializer_class = UserSerializer
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def perform_update(self, serializer):
        old = audit.snapshot(serializer.instance)
        user = serializer.save()
        audit.record(self.request, "UPDATE", user, old=old, new=audit.snapshot(user))

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        if user.pk == request.user.pk:
            return Response({"detail": "You cannot deactivate your own account."}, status=status.HTTP_400_BAD_REQUEST)
        if user.role == "ADMIN" and request.user.role != "ADMIN":
            return Response({"detail": "Only a system administrator can deactivate an administrator."},
                            status=status.HTTP_403_FORBIDDEN)
        user.is_active = False
        user.save(update_fields=["is_active"])
        audit.record(request, "DELETE", user)
        return Response(status=status.HTTP_204_NO_CONTENT)
