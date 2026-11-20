"""
ACCOUNTS MODELS — Custom User with Role-Based Access
======================================================
Uses email as the primary identifier (no username).
Roles determine what each user can see and do.

Concurrency note:
- User records are low-contention (one writer at a time)
- Default READ COMMITTED isolation is sufficient
"""
import uuid

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models

from apps.core.validators import IMAGE_VALIDATORS


class UserRole(models.TextChoices):
    """
    Business roles mapped from the proposal:
    - OWNER: Full access, sees everything, manages company
    - WORKER: Logs production output, views assigned tasks
    - SALESMAN: Enters orders from Saudi Arabia, manages buyers
    - BUYER: Limited portal access (FYP-3 enhancement)
    - ADMIN: System admin (for development/testing)
    """
    OWNER = 'OWNER', 'Business Owner'
    WORKER = 'WORKER', 'Factory Worker'
    SALESMAN = 'SALESMAN', 'Salesman'
    BUYER = 'BUYER', 'Wholesale Buyer'
    ADMIN = 'ADMIN', 'System Admin'


class UserManager(BaseUserManager):
    """Custom manager for email-based authentication."""

    def create_user(self, email, password=None, **extra_fields):
        if not email:
            raise ValueError('Email address is required')
        email = self.normalize_email(email).strip().lower()
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        extra_fields.setdefault('role', UserRole.ADMIN)

        if extra_fields.get('is_staff') is not True:
            raise ValueError('Superuser must have is_staff=True')
        if extra_fields.get('is_superuser') is not True:
            raise ValueError('Superuser must have is_superuser=True')

        return self.create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin):
    """
    Custom User model for the ERP system.

    Design decisions:
    - Email-based auth (no username — simpler for business users)
    - UUID primary key (security, distributed-safe)
    - Role field determines access level throughout the system
    - Separate first_name/last_name for report personalization
    """
    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )
    email = models.EmailField(
        unique=True,
        db_index=True,
        help_text="Primary login identifier"
    )
    first_name = models.CharField(
        max_length=150,
        help_text="First name"
    )
    last_name = models.CharField(
        max_length=150,
        blank=True,
        help_text="Last name"
    )
    role = models.CharField(
        max_length=10,
        choices=UserRole.choices,
        default=UserRole.WORKER,
        db_index=True,
        help_text="User role determines system permissions"
    )
    phone = models.CharField(
        max_length=20,
        blank=True,
        help_text="Contact phone number"
    )
    avatar = models.ImageField(
        upload_to='avatars/',
        validators=IMAGE_VALIDATORS,
        blank=True,
        null=True,
        help_text="Profile picture"
    )

    # Status flags
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    # Timestamps
    date_joined = models.DateTimeField(auto_now_add=True)
    last_login = models.DateTimeField(null=True, blank=True)

    objects = UserManager()

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['first_name']

    class Meta:
        ordering = ['first_name', 'last_name']
        verbose_name = 'User'
        verbose_name_plural = 'Users'

    def __str__(self):
        return f"{self.first_name} {self.last_name} ({self.role})"

    @property
    def full_name(self):
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def is_owner(self):
        return self.role == UserRole.OWNER

    @property
    def is_salesman(self):
        return self.role == UserRole.SALESMAN

    @property
    def is_worker(self):
        return self.role == UserRole.WORKER

    @property
    def is_buyer(self):
        return self.role == UserRole.BUYER
