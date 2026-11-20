"""
CSV / Excel exports.

Cells that begin with = + - @ (or a tab / carriage return) are prefixed with an
apostrophe so spreadsheet programs never evaluate user-entered text as a
formula (CSV/formula injection).
"""
import csv
import io
from datetime import date, datetime
from decimal import Decimal

from django.http import HttpResponse
from django.utils import timezone

_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def safe_cell(value):
    if value is None:
        return ""
    if isinstance(value, Decimal):
        return float(value)
    if isinstance(value, (int, float)):
        return value
    if isinstance(value, datetime):
        return timezone.localtime(value).strftime("%Y-%m-%d %H:%M") if timezone.is_aware(value) else value.strftime(
            "%Y-%m-%d %H:%M")
    if isinstance(value, date):
        return value.isoformat()
    text = str(value)
    if text.startswith(_FORMULA_PREFIXES):
        return "'" + text
    return text


def _filename(base, ext):
    return f"{base}_{timezone.localdate():%Y%m%d}.{ext}"


def csv_response(base, headers, rows):
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = f'attachment; filename="{_filename(base, "csv")}"'
    response.write("﻿")  # BOM so Excel opens UTF-8 (Arabic/Urdu names) correctly
    writer = csv.writer(response)
    writer.writerow(headers)
    for row in rows:
        writer.writerow([safe_cell(v) for v in row])
    return response


def xlsx_response(base, headers, rows, sheet_name="Data"):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter

    wb = Workbook()
    ws = wb.active
    ws.title = sheet_name[:31]
    header_font = Font(bold=True, color="FFFFFF")
    header_fill = PatternFill(start_color="1E3A5F", end_color="1E3A5F", fill_type="solid")
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font, cell.fill = header_font, header_fill
        cell.alignment = Alignment(horizontal="center")
    widths = [len(h) for h in headers]
    for r, row in enumerate(rows, 2):
        for c, value in enumerate(row, 1):
            v = safe_cell(value)
            ws.cell(row=r, column=c, value=v)
            widths[c - 1] = max(widths[c - 1], len(str(v)))
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[get_column_letter(i)].width = min(w + 3, 45)
    ws.freeze_panes = "A2"
    buf = io.BytesIO()
    wb.save(buf)
    response = HttpResponse(buf.getvalue(),
                            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    response["Content-Disposition"] = f'attachment; filename="{_filename(base, "xlsx")}"'
    return response


def tabular_response(fmt, base, headers, rows, sheet_name):
    if fmt == "xlsx":
        return xlsx_response(base, headers, rows, sheet_name)
    return csv_response(base, headers, rows)
