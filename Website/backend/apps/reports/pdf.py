"""
Branded PDF documents (ReportLab). Text supplied by users is escaped before
it is placed inside a Paragraph so it cannot inject ReportLab markup.
"""
import io
from decimal import Decimal
from xml.sax.saxutils import escape

from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from apps.core.models import Company

DARK = colors.HexColor("#0F172A")
BLUE = colors.HexColor("#3B82F6")
GRAY = colors.HexColor("#64748B")
GREEN = colors.HexColor("#10B981")
RED = colors.HexColor("#F43F5E")
GRID = colors.HexColor("#CBD5E1")
ZEBRA = colors.HexColor("#F8FAFC")


def money(value, currency):
    if value is None:
        return "—"
    return f"{currency} {Decimal(value):,.2f}"


def styles():
    s = getSampleStyleSheet()
    s.add(ParagraphStyle("DocTitle", parent=s["Heading1"], fontSize=16, textColor=DARK, spaceAfter=4 * mm))
    s.add(ParagraphStyle("Section", parent=s["Heading2"], fontSize=12, textColor=BLUE, spaceBefore=6 * mm,
                         spaceAfter=3 * mm))
    s.add(ParagraphStyle("Small", parent=s["Normal"], fontSize=8, textColor=GRAY))
    s.add(ParagraphStyle("Right", parent=s["Normal"], alignment=TA_RIGHT, fontSize=9))
    return s


def para(text, style):
    return Paragraph(escape(str(text)), style)


def table(rows, widths, *, header=True, align_right_from=None, extra=None):
    t = Table(rows, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ("FONTSIZE", (0, 0), (-1, -1), 8),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("GRID", (0, 0), (-1, -1), 0.3, GRID),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]
    if header:
        style += [("BACKGROUND", (0, 0), (-1, 0), DARK), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                  ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                  ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, ZEBRA])]
    if align_right_from is not None:
        style.append(("ALIGN", (align_right_from, 0), (-1, -1), "RIGHT"))
    t.setStyle(TableStyle(style + (extra or [])))
    return t


def build(title, elements):
    company = Company.objects.get_solo()
    generated = timezone.localtime().strftime("%d %b %Y %H:%M")

    def decorate(canvas, doc):
        canvas.saveState()
        w, h = A4
        canvas.setFillColor(DARK)
        canvas.rect(0, h - 26 * mm, w, 26 * mm, fill=True, stroke=False)
        canvas.setFillColor(colors.white)
        canvas.setFont("Helvetica-Bold", 14)
        canvas.drawString(18 * mm, h - 15 * mm, company.name[:60])
        if company.tagline:
            canvas.setFont("Helvetica", 8)
            canvas.drawString(18 * mm, h - 20 * mm, company.tagline[:90])
        canvas.setFont("Helvetica", 9)
        canvas.drawRightString(w - 18 * mm, h - 13 * mm, title[:70])
        canvas.drawRightString(w - 18 * mm, h - 19 * mm, f"Generated {generated}")
        canvas.setStrokeColor(BLUE)
        canvas.setLineWidth(2)
        canvas.line(0, h - 26 * mm, w, h - 26 * mm)
        canvas.setFillColor(GRAY)
        canvas.setFont("Helvetica", 7)
        footer = " · ".join(x for x in [company.phone, company.email, company.address_pakistan[:60]] if x)
        canvas.drawString(18 * mm, 10 * mm, footer[:120])
        canvas.drawRightString(w - 18 * mm, 10 * mm, f"Page {doc.page}")
        canvas.restoreState()

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, topMargin=33 * mm, bottomMargin=18 * mm,
                            leftMargin=18 * mm, rightMargin=18 * mm, title=title, author=company.name)
    doc.build(elements, onFirstPage=decorate, onLaterPages=decorate)
    return buf.getvalue()


def invoice_pdf(order):
    s = styles()
    cur = order.currency
    el = [para(f"Sales Invoice {order.order_number}", s["DocTitle"])]
    info = [
        ["Invoice #", order.order_number, "Invoice date", order.order_date.strftime("%d %b %Y")],
        ["Buyer", order.buyer_name, "Due date", order.due_date.strftime("%d %b %Y") if order.due_date else "—"],
        ["Phone", order.buyer_phone or "—", "Status", order.get_status_display()],
        ["Address", (order.buyer_address or "—")[:60], "Payment", order.get_payment_status_display()],
    ]
    el.append(table(info, [24 * mm, 62 * mm, 26 * mm, 62 * mm], header=False, extra=[
        ("GRID", (0, 0), (-1, -1), 0, colors.white), ("TEXTCOLOR", (0, 0), (0, -1), GRAY),
        ("TEXTCOLOR", (2, 0), (2, -1), GRAY), ("FONTNAME", (1, 0), (1, -1), "Helvetica-Bold"),
        ("FONTNAME", (3, 0), (3, -1), "Helvetica-Bold"), ("FONTSIZE", (0, 0), (-1, -1), 9)]))
    el += [Spacer(1, 4 * mm), HRFlowable(width="100%", color=GRID, thickness=0.5), para("Items", s["Section"])]
    rows = [["#", "Product", "SKU", "Size", "Colour", "Dozens", f"Price ({cur})", f"Total ({cur})"]]
    for i, it in enumerate(order.items.all(), 1):
        rows.append([str(i), it.product_name[:32], it.variant_sku, it.size, it.color, str(it.quantity),
                     f"{it.unit_price:,.2f}", f"{it.line_total:,.2f}"])
    el.append(table(rows, [8 * mm, 46 * mm, 30 * mm, 12 * mm, 18 * mm, 14 * mm, 22 * mm, 24 * mm],
                    align_right_from=5))
    el.append(Spacer(1, 4 * mm))
    totals = [["", "Subtotal", money(order.subtotal, cur)]]
    if order.discount_amount:
        totals.append(["", "Discount", "− " + money(order.discount_amount, cur)])
    if order.shipping_charge:
        totals.append(["", "Delivery charge", money(order.shipping_charge, cur)])
    totals += [["", "Invoice total", money(order.total_amount, cur)],
               ["", "Paid", money(order.amount_paid, cur)],
               ["", "Balance due", money(order.balance_due, cur)]]
    el.append(table(totals, [104 * mm, 34 * mm, 36 * mm], header=False, align_right_from=1, extra=[
        ("GRID", (0, 0), (-1, -1), 0, colors.white), ("FONTNAME", (1, 0), (-1, -1), "Helvetica-Bold"),
        ("LINEABOVE", (1, -1), (-1, -1), 1, DARK), ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("TEXTCOLOR", (2, -1), (2, -1), RED if order.balance_due > 0 else GREEN)]))
    payments = list(order.payments.filter(is_active=True).order_by("payment_date"))
    if payments:
        el.append(para("Payments received", s["Section"]))
        prow = [["Date", "Method", "Reference", f"Amount ({cur})"]]
        prow += [[p.payment_date.strftime("%d %b %Y"), p.get_payment_method_display(), p.reference_number or "—",
                  f"{p.amount:,.2f}"] for p in payments]
        el.append(table(prow, [35 * mm, 40 * mm, 60 * mm, 39 * mm], align_right_from=3))
    if order.notes:
        el += [para("Notes", s["Section"]), para(order.notes[:1500], s["Normal"])]
    return build(f"Invoice {order.order_number}", el)


def inventory_pdf(products):
    s = styles()
    el = [para("Inventory Summary", s["DocTitle"])]
    pk = sum(p["stock_pk"] for p in products)
    tr = sum(p["stock_transit"] for p in products)
    ksa = sum(p["stock_ksa"] for p in products)
    low = sum(1 for p in products if p["low"])
    el.append(table([["Products", "Pakistan Ready", "In Transit", "KSA Ready", "Low stock"],
                     [str(len(products)), f"{pk:,} dz", f"{tr:,} dz", f"{ksa:,} dz", str(low)]],
                    [34.8 * mm] * 5, extra=[("ALIGN", (0, 0), (-1, -1), "CENTER"), ("FONTSIZE", (0, 1), (-1, 1), 11),
                                           ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold")]))
    el.append(para("Stock by product (dozens)", s["Section"]))
    rows = [["Product", "Category", "PK", "Transit", "KSA", "Total", "Min", "Status"]]
    for p in products:
        rows.append([p["name"][:34], p["category"][:18], str(p["stock_pk"]), str(p["stock_transit"]),
                     str(p["stock_ksa"]), str(p["total"]), str(p["min"]), "LOW" if p["low"] else "OK"])
    el.append(table(rows, [50 * mm, 30 * mm, 14 * mm, 16 * mm, 14 * mm, 16 * mm, 14 * mm, 20 * mm],
                    align_right_from=2))
    return build("Inventory Summary", el)


def profit_loss_pdf(pl):
    s = styles()
    period = (f"{pl['date_from']:%d %b %Y} – {pl['date_to']:%d %b %Y}" if pl["date_from"]
              else f"All time to {pl['date_to']:%d %b %Y}")
    el = [para("Profit & Loss Statement", s["DocTitle"]), para(period, s["Small"]), Spacer(1, 4 * mm)]
    if not pl["rate_configured"]:
        el += [para("The SAR → PKR exchange rate is not set in Settings, so SAR amounts are shown in SAR only and "
                    "the combined profit cannot be calculated.", s["Normal"]), Spacer(1, 3 * mm)]
    else:
        el += [para(f"SAR amounts converted at 1 SAR = {pl['exchange_rate_sar_to_pkr']} PKR.", s["Small"]),
               Spacer(1, 3 * mm)]
    rows = [["Line", "Amount", "PKR"],
            ["Sales revenue", money(pl["revenue_sar"], "SAR"), money(pl["revenue_pkr"], "PKR")]]
    for c in pl["costs"]:
        rows.append([f"  {c['label']}", money(c["amount"], c["currency"]), money(c["amount_pkr"], "PKR")])
    rows += [["Total costs", "", money(pl["total_costs_pkr"], "PKR")],
             ["Net profit", "", money(pl["net_profit_pkr"], "PKR")],
             ["Net margin", "", f"{pl['net_margin_percent']}%" if pl["net_margin_percent"] is not None else "—"]]
    n = len(rows)
    el.append(table(rows, [80 * mm, 47 * mm, 47 * mm], align_right_from=1, extra=[
        ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"), ("FONTNAME", (0, n - 3), (-1, -1), "Helvetica-Bold"),
        ("LINEABOVE", (0, n - 3), (-1, n - 3), 1, DARK), ("TEXTCOLOR", (0, n - 2), (-1, n - 2), BLUE),
        ("FONTSIZE", (0, 0), (-1, -1), 9)]))
    c = pl["cash"]
    el.append(para("Cash movement in the period", s["Section"]))
    el.append(table([["Received from buyers", "Paid to workers", "Paid to suppliers", "Paid to salesmen"],
                     [money(c["received_from_buyers_sar"], "SAR"), money(c["paid_to_workers_pkr"], "PKR"),
                      money(c["paid_to_suppliers_pkr"], "PKR"), money(c["paid_to_salesmen_sar"], "SAR")]],
                    [43.5 * mm] * 4, extra=[("ALIGN", (0, 0), (-1, -1), "CENTER")]))
    el += [Spacer(1, 4 * mm), para(f"Invoices: {pl['orders_count']} · Dozens sold: {pl['dozens_sold']}", s["Small"])]
    return build("Profit & Loss", el)


def statement_pdf(contact, data):
    s = styles()
    cur = data["currency"]
    el = [para(f"Account Statement — {contact.full_name}", s["DocTitle"]),
          para(f"{contact.get_contact_type_display()} · {contact.phone_primary or ''} {contact.city or ''}",
               s["Small"]), Spacer(1, 3 * mm)]
    rows = [["Date", "Description", "Reference", "Charge", "Payment", "Balance"],
            ["", "Opening balance", "", "", "", f"{data['opening_balance']:,.2f}"]]
    for e in data["entries"]:
        rows.append([e["date"].strftime("%d %b %Y"), e["description"][:48], str(e["reference"])[:16],
                     f"{e['charge']:,.2f}" if e["charge"] else "", f"{e['payment']:,.2f}" if e["payment"] else "",
                     f"{e['balance']:,.2f}"])
    rows.append(["", "Closing balance", "", f"{data['total_charges']:,.2f}", f"{data['total_payments']:,.2f}",
                 f"{data['closing_balance']:,.2f}"])
    el.append(table(rows, [22 * mm, 64 * mm, 24 * mm, 22 * mm, 22 * mm, 22 * mm], align_right_from=3, extra=[
        ("FONTNAME", (0, -1), (-1, -1), "Helvetica-Bold"), ("LINEABOVE", (0, -1), (-1, -1), 1, DARK)]))
    meaning = ("Positive balance = amount the buyer owes us." if contact.contact_type == "BUYER"
               else "Positive balance = amount we owe this contact.")
    el += [Spacer(1, 3 * mm), para(f"All amounts in {cur}. {meaning}", s["Small"])]
    return build(f"Statement {contact.full_name}", el)
