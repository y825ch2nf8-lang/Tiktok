"""Erzeugt die Prüfdateien für tests/unit/extraction.test.ts mit unabhängigen Bibliotheken
(python-docx, openpyxl, reportlab), damit Leser und Schreiber nicht vom selben Code stammen.

Aufruf: python3 tests/fixtures/erzeugen.py
"""
import datetime as dt
from pathlib import Path

from docx import Document
from openpyxl import Workbook
from openpyxl.styles import Font
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

HERE = Path(__file__).parent
ITEMS = [
    ("1", "Demontage Altbad inkl. Entsorgung", 1, "psch", 1850.00),
    ("2", "Wandfliesen verlegen 30x60", 28, "m²", 64.00),
    ("3", "Handtuchheizkörper liefern und anschließen", 1, "Stk", 540.00),
]


def de(value: float) -> str:
    return f"{value:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def word() -> None:
    document = Document()
    document.sections[0].header.paragraphs[0].text = "Beispielbetrieb GmbH, Musterstadt"
    document.add_heading("Auftragsbestätigung", 0)
    document.add_paragraph("Auftragsnummer: AB-2026-041")
    document.add_paragraph("Datum: 21.07.2026")
    paragraph = document.add_paragraph("Regiestunden werden mit ")
    paragraph.add_run("58,00 €/Std.").bold = True
    paragraph.add_run(" berechnet & separat <nachgewiesen>.")
    table = document.add_table(rows=1, cols=6)
    for cell, title in zip(table.rows[0].cells, ["Pos.", "Bezeichnung", "Menge", "Einheit", "Einzelpreis", "Gesamt"]):
        cell.text = title
    for position, name, quantity, unit, price in ITEMS:
        row = table.add_row().cells
        for cell, value in zip(row, [position, name, str(quantity), unit, f"{de(price)} €", f"{de(price * quantity)} €"]):
            cell.text = value
    total = table.add_row().cells
    merged = total[0].merge(total[4])
    merged.text = "Nettobetrag"
    total[5].text = "4.182,00 €"
    document.save(HERE / "auftrag.docx")


def excel() -> None:
    book = Workbook()
    sheet = book.active
    sheet.title = "Regie KW 34"
    sheet["A1"] = "Stundennachweis Regie"
    sheet["A1"].font = Font(bold=True)
    sheet.append([])
    sheet.append(["Datum", "Mitarbeiter", "Tätigkeit", "Stunden"])
    sheet.append([dt.date(2026, 8, 18), "M. Krüger", "Estrich ausgleichen", 4.5])
    sheet.append([dt.date(2026, 8, 19), None, "Rohrleitung versetzen", 7])
    for row in (4, 5):
        sheet.cell(row=row, column=1).number_format = "DD.MM.YYYY"
    sheet.append(["Summe", None, None, "=SUM(D4:D5)"])
    second = book.create_sheet("Zeiten als Uhrzeit")
    second.append(["Tätigkeit", "Stunden"])
    second.append(["Kabelkanal nachrüsten", dt.timedelta(hours=3, minutes=30)])
    second["B2"].number_format = "[h]:mm"
    hidden = book.create_sheet("Interne Kalkulation")
    hidden["A1"] = "GEHEIMER AUFSCHLAG"
    hidden.sheet_state = "hidden"
    book.save(HERE / "stunden.xlsx")


def pdf() -> None:
    page = canvas.Canvas(str(HERE / "angebot.pdf"), pagesize=A4)
    page.setFont("Helvetica-Bold", 16)
    page.drawString(20 * mm, 270 * mm, "Angebot")
    page.setFont("Helvetica", 10)
    page.drawString(20 * mm, 262 * mm, "Angebotsnummer: AN-2026-041")
    page.drawRightString(190 * mm, 262 * mm, "Datum: 14.07.2026")
    y = 245
    for x, title in [(20, "Pos."), (32, "Bezeichnung"), (118, "Menge"), (134, "Einheit")]:
        page.drawString(x * mm, y * mm, title)
    page.drawRightString(168 * mm, y * mm, "Einzelpreis")
    page.drawRightString(190 * mm, y * mm, "Gesamt")
    for position, name, quantity, unit, price in ITEMS:
        y -= 8
        page.drawString(20 * mm, y * mm, position)
        page.drawString(32 * mm, y * mm, name)
        page.drawRightString(128 * mm, y * mm, de(quantity))
        page.drawString(134 * mm, y * mm, unit)
        page.drawRightString(168 * mm, y * mm, f"{de(price)} €")
        page.drawRightString(190 * mm, y * mm, f"{de(price * quantity)} €")
    page.drawString(32 * mm, (y - 5) * mm, "Fabrikat nach Wahl, Anschluss an vorhandene Leitung")
    page.drawString(130 * mm, (y - 14) * mm, "Nettobetrag")
    page.drawRightString(190 * mm, (y - 14) * mm, "4.182,00 €")
    page.showPage()
    page.setFont("Helvetica", 10)
    page.drawString(20 * mm, 270 * mm, "Regiestunden werden mit 58,00 €/Std. berechnet.")
    page.save()

    scan = canvas.Canvas(str(HERE / "scan.pdf"), pagesize=A4)
    scan.rect(20 * mm, 100 * mm, 100 * mm, 60 * mm, fill=1)
    scan.save()

    locked = canvas.Canvas(str(HERE / "gesperrt.pdf"), pagesize=A4, encrypt="geheim")
    locked.drawString(20 * mm, 270 * mm, "Streng geheim")
    locked.save()


word()
excel()
pdf()
