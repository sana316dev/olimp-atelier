"""Parcours PDF réel et relecture des QR codes de la feuille A4 en niveaux de gris."""
import os
from pathlib import Path
from io import BytesIO
from zipfile import ZipFile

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
    def settings():
        page.locator("nav").get_by_role("button", name="Réglages", exact=True).click()
    link=page.get_by_label("Lien Google pour les avis")
    saved_link=page.get_by_role("link",name="Ouvrir le lien enregistré")
    first="https://example.org/premier-lien-test"
    review="https://example.org/nouveau-lien-test"
    panel=page.get_by_role("region",name="Avis Google")
    def download_code(fmt):
        with page.expect_download() as event:
            panel.get_by_role("link",name="Télécharger le QR code en "+fmt).click()
        f=event.value
        assert f.suggested_filename=="olimp-toitures-avis-google."+fmt.lower()
        raw=Path(f.path()).read_bytes()
        if fmt=="PNG":
            png=Image.open(BytesIO(raw))
            assert png.size==(2048,2048)
            return [code.text for code in zxingcpp.read_barcodes(png)]
        with fitz.open(stream=raw,filetype="svg") as svg:
            return codes(svg[0],300)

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
    settings()
    expect(panel).to_be_visible()
    identity=page.locator(".settings > section").first
    assert panel.bounding_box()["x"] >= identity.bounding_box()["x"]+identity.bounding_box()["width"]
    expect(panel.get_by_role("link",name="Télécharger le QR code en PNG")).to_have_count(0)
    page.get_by_label("Mentions en pied de page").fill("Test du formulaire entreprise")
    link.fill(first);btn("Enregistrer le lien").click()
    expect(saved_link).to_have_attribute("href",first)
    expect(page.get_by_label("Mentions en pied de page")).to_have_value("Test du formulaire entreprise")
    open_job()
    page.get_by_label("Joindre le feuillet avis et recommandations au ZIP").check()
    btn("Marquer comme remis au client").click()
    expect(btn("Marquer comme remis au client")).to_have_count(0)
    close()
    settings()
    link.fill("http://example.org/non-securise");btn("Enregistrer le lien").click()
    expect(panel.get_by_role("alert")).to_contain_text("HTTPS")
    link.fill("https://example.org/"+"z"*1500);btn("Enregistrer le lien").click()
    expect(panel.get_by_role("alert")).to_contain_text("trop long")
    expect(saved_link).to_have_attribute("href",first)
    link.fill(review)
    assert download_code("PNG")==[first]
    btn("Enregistrer le lien").click()
    expect(saved_link).to_have_attribute("href",review)
    btn("Enregistrer les réglages").click()
    expect(page.get_by_text("Réglages enregistrés.",exact=True)).to_be_visible()
    assert download_code("PNG")==[review] and download_code("SVG")==[review]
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
    with page.expect_download() as event:btn("Exporter le dossier ZIP").click()
    with ZipFile(event.value.path()) as archive, fitz.open(stream=archive.read("Rapport/Apres-votre-chantier.pdf"),filetype="pdf") as doc:
        assert review in codes(doc[0]) and first not in codes(doc[0])
    close();settings()
    for width in [390,320]:
        page.set_viewport_size({"width":width,"height":844})
        expect(panel.get_by_role("img",name="QR code du lien d’avis Google enregistré")).to_be_visible()
        assert not page.evaluate("document.documentElement.scrollWidth>innerWidth")
    page.set_viewport_size({"width":1320,"height":900})
    link.fill("");btn("Enregistrer le lien").click()
    expect(saved_link).to_have_count(0)
    expect(panel.get_by_role("link",name="Télécharger le QR code en PNG")).to_have_count(0)
    open_job()
    with fitz.open(stream=export("Aperçu du feuillet client"),filetype="pdf") as doc:
        assert len(codes(doc[0]))==1 and codes(doc[0])[0].startswith("BEGIN:VCARD")
    browser.close()
print("A4, contact seul, avis et contact, liens et rapport imprimable vérifiés. QR décodés à 100, 150 et 300 ppp.")
