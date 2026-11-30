"""Vérifie les pages imprimées depuis le parcours de réception sur mobile."""
import os
from pathlib import Path
import fitz
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM","/usr/bin/chromium"),args=["--no-sandbox"])
    page=browser.new_page(viewport={"width":390,"height":844})
    page.goto(os.getenv("OLIMP_RECETTE_URL","http://127.0.0.1:3210"))
    btn=lambda name:page.get_by_role("button",name=name,exact=True)
    def export(action):
        btn(action).click()
        expect(page.locator(".pdf-stage canvas[data-rendered=true]")).to_be_visible()
        with page.expect_download() as dl:btn("Télécharger").click()
        content=Path(dl.value.path()).read_bytes()
        page.locator("dialog[open]").last.get_by_role("button",name="Fermer",exact=True).click()
        return content
    btn("Ouvrir le chantier").click()
    btn("Rapports et pièces").click()
    page.locator(".row").filter(has_text="Fin de travaux").click()
    normal=export("Aperçu du rapport")
    with fitz.open(stream=normal,filetype="pdf") as f:
        assert len(f)==1
        txt=" ".join(f[0].get_text().split())
        assert all(v in txt for v in ["La maison des Tilleuls","Camille Rivière","Avant nettoyage","Après nettoyage","Travaux réalisés"])
        assert len(f[0].get_images())>=3
        if os.getenv("OLIMP_EXEMPLE_RAPPORT"):
            Path(os.environ["OLIMP_EXEMPLE_RAPPORT"]).write_bytes(normal)
    page.get_by_label("Réserves",exact=True).fill("Solin à vérifier après la prochaine pluie.")
    btn("Faire signer la réception sur place").click()
    doc=export("Lire le document à signer")
    with fitz.open(stream=doc,filetype="pdf") as f:
        text=" ".join(p.get_text() for p in f)
        assert "Réserves" in text and "Solin à vérifier" in text and "Publication non autorisée" in text
    page.locator("dialog[open]").last.get_by_role("button",name="Fermer",exact=True).click()
    form=page.get_by_label("Constats sur place",exact=True)
    observations=[f"Constat {i:03d} sur la reprise du versant nord et des abergements." for i in range(112)]
    form.fill("\n".join(observations))
    page.get_by_label("Légende",exact=True).first.fill("Première légende "+"élément de toiture "*220+"Fin de légende.")
    long=export("Aperçu du rapport")
    with fitz.open(stream=long,filetype="pdf") as f:
        assert len(f)>3
        text=" ".join(" ".join(p.get_text().split()) for p in f)
        for phrase in observations: assert phrase in text
        assert "Fin de légende." in text and "Solin à vérifier" in text and "Après nettoyage" in text
        for i,pg in enumerate(f):
            assert f"{i+1} / {len(f)}" in pg.get_text()
            for word in pg.get_text("words"):
                assert 0<=word[0]<word[2]<596 and 0<=word[1]<word[3]<843
    browser.close()
print("Rapport sur une page, réception avec réserves et rapport multipage contrôlés.")
