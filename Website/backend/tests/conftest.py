"""Shared fixtures for the API test-suite."""
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.core.models import Company
from apps.inventory.models import Product, ProductCategory, ProductVariant
from apps.production.models import ProductionOperation
from apps.records.models import BusinessContact, ContactType

PASSWORD = "Str0ng-Test-Passw0rd!"


@pytest.fixture
def owner(db):
    return User.objects.create_user(email="owner@example.com", password=PASSWORD, first_name="Olivia",
                                    last_name="Owner", role="OWNER")


@pytest.fixture
def admin_user(db):
    return User.objects.create_superuser(email="admin@example.com", password=PASSWORD, first_name="Ada")


@pytest.fixture
def worker_user(db):
    return User.objects.create_user(email="worker@example.com", password=PASSWORD, first_name="Wasim",
                                    role="WORKER")


@pytest.fixture
def api():
    return APIClient()


@pytest.fixture
def client_as(api):
    def _login(user):
        api.force_authenticate(user=user)
        return api
    return _login


@pytest.fixture
def owner_api(client_as, owner):
    return client_as(owner)


@pytest.fixture
def company(db):
    c = Company.objects.get_solo()
    c.name = "Test Footwear"
    c.sar_to_pkr_rate = Decimal("75.00")
    c.default_shipment_cost_per_dozen_sar = Decimal("5.00")
    c.default_credit_days = 30
    c.save()
    return c


@pytest.fixture
def category(db):
    return ProductCategory.objects.create(name="Sandals")


@pytest.fixture
def product(category):
    return Product.objects.create(name="Classic Sandal", sku_prefix="CS01", category=category,
                                  base_material_cost=Decimal("4000"), labor_cost=Decimal("2000"),
                                  shipping_cost=Decimal("1000"), overhead_cost=Decimal("500"),
                                  wholesale_price=Decimal("120"), min_stock_threshold=5)


@pytest.fixture
def variant(product):
    return ProductVariant.objects.create(product=product, size="41", color="Black")


@pytest.fixture
def variant2(product):
    return ProductVariant.objects.create(product=product, size="42", color="Brown")


@pytest.fixture
def buyer(db):
    return BusinessContact.objects.create(contact_type=ContactType.BUYER, full_name="Khalid Buyer", city="Riyadh")


@pytest.fixture
def worker(db):
    return BusinessContact.objects.create(contact_type=ContactType.WORKER, full_name="Imran Worker")


@pytest.fixture
def supplier(db):
    return BusinessContact.objects.create(contact_type=ContactType.SUPPLIER, full_name="Leather Supplier")


@pytest.fixture
def salesman(db):
    return BusinessContact.objects.create(contact_type=ContactType.SALESMAN, full_name="Hassan Salesman",
                                          salary_sar=Decimal("1800"), salary_day=1)


@pytest.fixture
def ops(db):
    """The five standard operations created by the data migration."""
    return {op.name: op for op in ProductionOperation.objects.all()}


def set_stock(variant, pk=0, transit=0, ksa=0):
    ProductVariant.objects.filter(pk=variant.pk).update(stock_pk=pk, stock_transit=transit, stock_ksa=ksa)
    variant.refresh_from_db()
    return variant
