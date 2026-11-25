"""The demo-data command must work whatever today's date is."""
from datetime import date
from unittest import mock

import pytest
from django.core.management import call_command
from django.utils import timezone

from apps.finance.models import SalesmanLedgerEntry


@pytest.mark.parametrize("today", [date(2026, 1, 31), date(2026, 3, 1), date(2026, 7, 31),
                                   date(2026, 11, 25), date(2026, 12, 31), date(2028, 2, 29)])
def test_seed_demo_runs_on_any_date(owner, today):
    with mock.patch.object(timezone, "localdate", return_value=today):
        call_command("seed_demo", user=owner.email, allow_production=True, verbosity=0)
    months = SalesmanLedgerEntry.objects.filter(entry_type="SALARY").values_list("salary_month", flat=True)
    assert len(months) == len(set(months)) == 8
    assert SalesmanLedgerEntry.objects.filter(entry_date__gt=today).count() == 0
