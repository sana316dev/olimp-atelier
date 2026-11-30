"""Parcours PDF réel et relecture des QR codes de la feuille A4 en niveaux de gris."""
import os
from pathlib import Path

import fitz
from PIL import Image
from playwright.sync_api import sync_playwright, expect
import zxingcpp


def codes(page, dpi=150):
    pixels = page.get_pixmap(dpi=dpi, colorspace=fitz.csGRAY)
    gray = Image.frombytes("L", (pixels.width,pixels.height), pixels.samples)
    return [code.text for code in zxingcpp.read_barcodes(gray)]


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM","/usr/bin/chromium"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":1320,"height":900},accept_downloads=True)
    page.goto(os.environ.get("OLIMP_RECETTE_URL","http://127.0.0.1:3210"))
    btn = lambda name: page.get_by_role("button",name=name,exact=True)
    def open_job():
        page.locator("nav").get_by_role("button",name="Accueil",exact=True).click()
        btn("Ouvrir le chantier").click()
        btn("Rapports et pièces").click()
        page.locator(".row").filter(has_text="Fin de travaux").click()
    def close():
        page.locator("dialog[open]").last.get_by_role("button",name="Fermer",exact=True).click()
    def export(button):
        btn(button).click()
        expect(page.locator(".pdf-stage canvas[data-rendered=true]")).to_be_visible()
        with page.expect_download() as event:
            btn("Télécharger").click()
        data=Path(event.value.path()).read_bytes()
        close()
        return data
    review="https://example.org/fiche-google-test"
    open_job()
    default=export("Aperçu du feuillet client")
    with fitz.open(stream=default,filetype="pdf") as doc:
        assert len(doc)==1
        leaflet=doc[0]
        assert round(leaflet.rect.width)==595 and round(leaflet.rect.height)==842
        for dpi in (100,150,300):
            items=codes(leaflet,dpi)
            assert len(items)==1 and items[0].startswith("BEGIN:VCARD") and "21 rue des Meuniers" in items[0],items
            assert "Tilleuls" not in items[0] and "Camille" not in items[0] and "EMAIL" not in items[0]
        if os.environ.get("OLIMP_EXEMPLE_FEUILLET"):
            Path(os.environ["OLIMP_EXEMPLE_FEUILLET"]).write_bytes(default)
    original=export("Aperçu du rapport")
    close()
    page.locator("nav").get_by_role("button",name="Réglages",exact=True).click()
    page.get_by_label("Lien Google pour les avis").fill(review)
    btn("Enregistrer les réglages").click()
    expect(page.get_by_text("Réglages enregistrés.",exact=True)).to_be_visible()
    open_job()
    with fitz.open(stream=export("Aperçu du feuillet client"),filetype="pdf") as doc:
        assert len(doc)==1
        for dpi in (100,150,300):
            items=codes(doc[0],dpi)
            assert len(items)==2 and review in items,items
        assert any(link.get("uri")==review for link in doc[0].get_links())
    with fitz.open(stream=export("Rapport et feuillet à imprimer"),filetype="pdf") as combined, fitz.open(stream=original,filetype="pdf") as original_pdf:
        assert len(combined)==len(original_pdf)+1
        assert combined[0].get_text()==original_pdf[0].get_text()
        assert review in codes(combined[-1])
    browser.close()
print("A4, contact seul, avis et contact, liens et rapport imprimable vérifiés. QR décodés à 100, 150 et 300 ppp.")
