"""
Load a realistic demo data set for presentations and manual testing.

    python manage.py seed_demo --user owner@example.com

Everything is created through the same service functions the API uses, so
stock, ledgers, the upper pool and invoices are internally consistent. The
command refuses to run when DEBUG is off unless --allow-production is given,
and it never creates login accounts.
"""
import random
from datetime import date, timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import User
from apps.core.models import Company
from apps.finance.ledgers import contact_summary
from apps.finance.models import Expense, SalesmanLedgerEntry, SupplierPayment, SupplierPurchase
from apps.inventory import services as inventory_services
from apps.inventory.models import Product, ProductCategory, ProductVariant, RawMaterial
from apps.orders import services as order_services
from apps.production import services as production_services
from apps.production.models import ProductionOperation
from apps.records.models import BusinessContact, ContactType

CATEGORIES = ["Sandals", "Slippers", "Sliders", "Arabic Shoes"]
PRODUCTS = [
    # name, category, material, labour, shipping, overhead (PKR/dz), price (SAR/dz)
    ("Classic Arabic Sandal", "Sandals", 4200, 1800, 900, 300, 135),
    ("Sport Slider Pro", "Sliders", 2400, 1200, 700, 200, 85),
    ("Royal Comfort Slipper", "Slippers", 3300, 1450, 800, 250, 110),
    ("Desert Walker", "Arabic Shoes", 5400, 2400, 1100, 400, 185),
]
SIZES = ["40", "41", "42", "43"]
COLOURS = [("Black", "#111827"), ("Brown", "#7C4A2D")]
RATES = {"Upper Making": 450, "Upper Stitching": 300, "Sole Cutting": 200, "Sole Fixing": 350,
         "Finishing & Packing": 250}


class Command(BaseCommand):
    help = "Create demo products, contacts, production, shipments, invoices and payments."

    def add_arguments(self, parser):
        parser.add_argument("--user", help="E-mail of the OWNER/ADMIN account that records the demo entries.")
        parser.add_argument("--allow-production", action="store_true")
        parser.add_argument("--seed", type=int, default=2026, help="Random seed for repeatable demo data.")

    def handle(self, *args, **opts):
        if not settings.DEBUG and not opts["allow_production"]:
            raise CommandError("Refusing to load demo data with DEBUG off. Use --allow-production to override.")
        if Product.objects.exists():
            raise CommandError("The database already contains products. Demo data is only loaded into an empty ERP.")
        users = User.objects.filter(role__in=["OWNER", "ADMIN"], is_active=True)
        if opts["user"]:
            users = users.filter(email__iexact=opts["user"])
        user = users.order_by("date_joined").first()
        if user is None:
            raise CommandError("Create an owner/admin first (python manage.py createsuperuser).")
        rng = random.Random(opts["seed"])  # noqa: S311 - repeatable demo data, not security related
        with transaction.atomic():
            self._seed(user, rng)
        self.stdout.write(self.style.SUCCESS("Demo data loaded."))

    def _seed(self, user, rng):
        today = timezone.localdate()
        start = today - timedelta(days=240)

        company = Company.objects.get_solo()
        company.name = company.name if company.name != "My Company" else "Demo Footwear Co."
        company.sar_to_pkr_rate = company.sar_to_pkr_rate or Decimal("74.50")
        company.default_shipment_cost_per_dozen_sar = Decimal("6.00")
        company.save()

        for op in ProductionOperation.objects.all():
            op.default_rate_per_dozen = Decimal(RATES.get(op.name, 0))
            op.save()
        ops = {op.name: op for op in ProductionOperation.objects.all()}

        cats = {name: ProductCategory.objects.create(name=name, display_order=i) for i, name in enumerate(CATEGORIES)}
        variants = []
        for name, cat, mat, lab, ship, ovh, price in PRODUCTS:
            product = Product.objects.create(
                name=name, sku_prefix="".join(w[0] for w in name.split()).upper() + "01", category=cats[cat],
                base_material_cost=mat, labor_cost=lab, shipping_cost=ship, overhead_cost=ovh,
                wholesale_price=price, min_stock_threshold=40)
            for size in SIZES:
                for colour, hex_code in COLOURS:
                    variants.append(ProductVariant.objects.create(product=product, size=size, color=colour,
                                                                  color_hex=hex_code))

        workers = [BusinessContact.objects.create(contact_type=ContactType.WORKER, full_name=n, worker_role=r,
                                                  city="Lahore", country="Pakistan", worker_join_date=start)
                   for n, r in [("Imran Khan", "Upper Making"), ("Bilal Ahmad", "Upper Stitching"),
                                ("Tariq Mehmood", "Sole Fixing"), ("Usman Ali", "Finishing & Packing")]]
        buyers = [BusinessContact.objects.create(contact_type=ContactType.BUYER, full_name=n, company_name=c,
                                                 city=city, country="Saudi Arabia")
                  for n, c, city in [("Khalid Al-Rashid", "Al-Rashid Trading", "Riyadh"),
                                     ("Ahmed Al-Fahad", "Fahad Shoes", "Jeddah"),
                                     ("Faisal Al-Otaibi", "Otaibi Wholesale", "Dammam")]]
        salesman = BusinessContact.objects.create(contact_type=ContactType.SALESMAN, full_name="Hassan Raza",
                                                  salesman_territory="Riyadh", city="Riyadh",
                                                  country="Saudi Arabia", salary_sar=Decimal("1800"), salary_day=1)
        supplier = BusinessContact.objects.create(contact_type=ContactType.SUPPLIER, full_name="Lahore Leather House",
                                                  supplier_material_type="Leather, PU", city="Lahore",
                                                  country="Pakistan", supplier_payment_terms="Net 30")
        leather = RawMaterial.objects.create(name="PU Leather", unit="sq.ft", unit_cost=Decimal("140"),
                                             supplier_name=supplier.full_name)

        # Production → PK stock, shipments → transit/KSA, invoices → buyers, over eight months.
        for month in range(8):
            # One entry per calendar month (salary is unique per month), on the 3rd.
            year, month_index = divmod(start.month - 1 + month, 12)
            day = date(start.year + year, month_index + 1, 3)
            SupplierPurchase.objects.create(supplier=supplier, purchase_date=day, description="PU leather",
                                            raw_material=leather, quantity=Decimal("400"),
                                            amount=Decimal("56000"), recorded_by=user)
            leather.current_stock += Decimal("400")
            leather.save()
            if month:
                SupplierPayment.objects.create(supplier=supplier, payment_date=day, amount=Decimal("50000"),
                                               recorded_by=user)
            SalesmanLedgerEntry.objects.create(salesman=salesman, entry_type="SALARY", entry_date=day,
                                               salary_month=day.strftime("%Y-%m"), amount=Decimal("1800"),
                                               recorded_by=user)
            SalesmanLedgerEntry.objects.create(salesman=salesman, entry_type="EXPENSE", expense_category="RENT",
                                               entry_date=day, amount=Decimal("600"), description="Room rent",
                                               recorded_by=user)
            SalesmanLedgerEntry.objects.create(salesman=salesman, entry_type="PAYMENT", entry_date=day,
                                               amount=Decimal("2200"), recorded_by=user)
            Expense.objects.create(title="Factory electricity", category="UTILITIES", amount=Decimal("38000"),
                                   currency="PKR", expense_date=day, recorded_by=user)

            batch_items = []
            for variant in rng.sample(variants, 6):
                qty = Decimal(rng.choice([10, 12, 15, 18]) + month)
                for op_name, worker in zip(["Upper Making", "Upper Stitching", "Sole Fixing", "Finishing & Packing"],
                                           workers, strict=True):
                    op = ops[op_name]
                    production_services.create_log(worker=worker, product_variant=variant, operation=op,
                                                   quantity_dozens=qty, rate_per_dozen=op.default_rate_per_dozen,
                                                   date=day, notes="", user=user)
                batch_items.append({"variant_id": variant.pk, "quantity_dozens": int(qty) - 2})
            for worker in workers:
                owed = contact_summary(worker)["balance"]
                share = Decimal(rng.choice(["0.80", "0.90", "1.00"]))
                amount = (owed * share / 500).quantize(Decimal("1")) * 500  # round to Rs 500 like real cash payments
                if amount > 0:
                    production_services.create_payment(worker=worker, amount=amount, date=day + timedelta(days=6),
                                                       is_advance=False, notes="Weekly payment", user=user)

            batch = inventory_services.dispatch_shipment(items=batch_items, user=user,
                                                         departure_date=day + timedelta(days=3))
            if month < 7:
                inventory_services.receive_shipment(batch.pk, user=user, arrival_date=day + timedelta(days=20))

            for buyer in buyers:
                sale_day = day + timedelta(days=22 + rng.randint(0, 6))
                if sale_day > today:
                    continue
                lines = []
                for variant in rng.sample(variants, 3):
                    variant.refresh_from_db()
                    available = variant.stock_ksa + variant.stock_transit + variant.stock_pk
                    qty = min(rng.choice([8, 10, 12, 15]) + month, available)
                    if qty > 0:
                        lines.append({"variant_id": variant.pk, "quantity": qty, "unit_price": None})
                if not lines:
                    continue
                order, _ = order_services.create_invoice(user=user, data={
                    "buyer_id": buyer.pk, "items": lines, "order_date": sale_day,
                    "upfront_payment": Decimal("0"), "allow_smart_skip": True})
                paid_share = rng.choice([Decimal("1"), Decimal("1"), Decimal("0.5"), Decimal("0")])
                amount = (order.total_amount * paid_share).quantize(Decimal("0.01"))
                pay_day = min(today, sale_day + timedelta(days=rng.randint(5, 45)))
                if amount > 0:
                    order_services.record_payment(order.pk, amount=amount, user=user, payment_date=pay_day)
