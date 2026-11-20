from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import User, UserRole


def user_payload(user):
    return {
        "id": str(user.id),
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "full_name": user.full_name,
        "role": user.role,
        "role_display": user.get_role_display(),
        "phone": user.phone,
        "avatar": user.avatar.url if user.avatar else None,
    }


class LoginSerializer(TokenObtainPairSerializer):
    """Email + password login that also returns the user's profile."""

    default_error_messages = {"no_active_account": "Invalid email or password."}

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        return token

    def validate(self, attrs):
        attrs[self.username_field] = attrs.get(self.username_field, "").strip().lower()
        data = super().validate(attrs)
        data["user"] = user_payload(self.user)
        return data


class ProfileSerializer(serializers.ModelSerializer):
    """The signed-in user's own profile. Role and status cannot be self-edited."""

    full_name = serializers.CharField(read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = User
        fields = (
            "id", "email", "first_name", "last_name", "full_name", "role", "role_display",
            "phone", "avatar", "date_joined", "last_login",
        )
        read_only_fields = ("id", "email", "role", "date_joined", "last_login")


class UserSerializer(serializers.ModelSerializer):
    """User management by the owner/admin."""

    full_name = serializers.CharField(read_only=True)
    role_display = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = User
        fields = (
            "id", "email", "first_name", "last_name", "full_name", "role", "role_display",
            "phone", "is_active", "date_joined", "last_login",
        )
        read_only_fields = ("id", "date_joined", "last_login")

    def validate_email(self, value):
        value = value.strip().lower()
        qs = User.objects.filter(email__iexact=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value

    def validate(self, attrs):
        request = self.context["request"]
        actor = request.user
        target = self.instance
        new_role = attrs.get("role")

        if new_role == UserRole.ADMIN and actor.role != UserRole.ADMIN:
            raise serializers.ValidationError({"role": "Only a system administrator can grant the ADMIN role."})
        if target is not None:
            if target.role == UserRole.ADMIN and actor.role != UserRole.ADMIN:
                raise serializers.ValidationError("Only a system administrator can modify an administrator account.")
            if target.pk == actor.pk:
                if new_role is not None and new_role != target.role:
                    raise serializers.ValidationError({"role": "You cannot change your own role."})
                if attrs.get("is_active") is False:
                    raise serializers.ValidationError({"is_active": "You cannot deactivate your own account."})
        return attrs


class UserCreateSerializer(UserSerializer):
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ("password", "confirm_password")

    def validate(self, attrs):
        attrs = super().validate(attrs)
        if attrs["password"] != attrs.pop("confirm_password"):
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        candidate = User(email=attrs.get("email", ""), first_name=attrs.get("first_name", ""),
                         last_name=attrs.get("last_name", ""))
        validate_password(attrs["password"], user=candidate)
        return attrs

    def create(self, validated_data):
        password = validated_data.pop("password")
        return User.objects.create_user(password=password, **validated_data)


class ChangePasswordSerializer(serializers.Serializer):
    old_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(trim_whitespace=False)

    def validate_old_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate(self, attrs):
        if attrs["old_password"] == attrs["new_password"]:
            raise serializers.ValidationError({"new_password": "The new password must be different."})
        validate_password(attrs["new_password"], user=self.context["request"].user)
        return attrs


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()
