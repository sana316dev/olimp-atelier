"""Signature d'un devis et d'une réception avec réserves sur écran mobile."""
from pathlib import Path
import hashlib, os, subprocess, tempfile
from playwright.sync_api import expect, sync_playwright

out = Path(tempfile.mkdtemp(prefix="atelier-signature-"))
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":390,"height":844},has_touch=True)
    page.goto(os.getenv("OLIMP_RECETTE_URL","http://127.0.0.1:3210"))
    button = lambda text: page.get_by_role("button", name=text, exact=True)
    def draw():
        pad=page.get_by_label("Zone de signature manuscrite")
        pad.scroll_into_view_if_needed()
        box=pad.bounding_box()
        x,y=box['x']+14,box['y']+33
        cdp=page.context.new_cdp_session(page)
        for t,dx,dy in [('touchStart',0,0),('touchMove',20,-13),('touchMove',43,6),('touchEnd',43,6)]:
            cdp.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[] if t=='touchEnd' else [{'x':x+dx,'y':y+dy}]})
        cdp.detach()
    def sign(photo=None):
        confirm=button("Confirmer ma signature")
        expect(confirm).to_be_disabled()
        web=page.get_by_role("checkbox",name="Site internet d’Olimp’Toitures",exact=True)
        social=page.get_by_role("checkbox",name="Réseaux sociaux d’Olimp’Toitures",exact=True)
        if photo is None:
            expect(web).to_have_count(0)
        else:
            expect(web).not_to_be_checked()
            expect(social).not_to_be_checked()
            if photo[0]: web.check()
            if photo[1]: social.check()
        button("Lire le document à signer").click()
        expect(page.locator(".pdf-stage canvas[data-rendered=true]")).to_be_visible()
        page.locator("dialog[open]").last.get_by_label("Fermer",exact=True).click()
        page.get_by_label("Nom et prénom du signataire").fill("Camille Exemple")
        mandatory=page.get_by_role("checkbox",name="Je prononce" if photo is not None else "J’ai lu",exact=False)
        mandatory.check()
        draw()
        expect(confirm).to_be_enabled()
        button("Effacer le tracé").click()
        expect(confirm).to_be_disabled()
        draw()
        if photo is not None:
            social.set_checked(not photo[1])
            expect(confirm).to_be_disabled()
            social.set_checked(photo[1])
            draw()
            expect(confirm).to_be_enabled()
        confirm.click()
        expect(page.locator(".signature-form")).to_have_count(0)
    def download(label, name):
        with page.expect_download() as dl: button(label).click()
        dest=out/name
        dl.value.save_as(dest)
        return dest
    def pdf_text(file):
        return subprocess.check_output(["pdftotext",str(file),"-"]).decode()
    button("Ouvrir le chantier").click()
    button("Devis et factures").click()
    page.get_by_role("button",name="Devis · D-",exact=False).click()
    button("Faire signer le devis sur place").click()
    sign()
    pdf=download("Télécharger le PDF","devis.pdf")
    text=pdf_text(pdf)
    assert "Camille Exemple" in text and "SHA-256" in text and "Bon pour accord" in text
    subprocess.run(["pdfdetach","-savefile","document-presente.pdf","-o",str(out/"original.pdf"),str(pdf)],check=True)
    assert hashlib.sha256((out/"original.pdf").read_bytes()).hexdigest() in "".join(text.split())
    assert download("Télécharger le PDF","copie.pdf").read_bytes()==pdf.read_bytes()
    button("Dupliquer le devis").click()
    expect(button("Faire signer le devis sur place")).to_be_visible()
    button("Fermer").click()
    button("Rapports et pièces").click()
    page.get_by_role("button",name="Fin de travaux",exact=False).first.click()
    page.get_by_label("Réserves",exact=True).fill("Solin nord à reprendre.")
    button("Faire signer la réception sur place").click()
    expect(page.locator(".signature-summary")).to_contain_text("Solin nord à reprendre.")
    sign((True,False))
    expect(page.get_by_label("Réserves",exact=True)).to_be_disabled()
    receipt=download("Télécharger le rapport PDF","reception.pdf")
    text=pdf_text(receipt)
    assert "Solin nord à reprendre." in text and "Camille Exemple" in text and "Procès-verbal" in text
    def decisions(document,web,social):
        text=" ".join(pdf_text(document).split())
        for channel,allowed in [("Site internet",web),("Réseaux sociaux",social)]:
            wanted=channel+" d’Olimp’Toitures · Publication "+("autorisée" if allowed else "non autorisée")
            assert wanted in text, (wanted,text[-1600:])
    decisions(receipt,True,False)
    subprocess.run(["pdfdetach","-savefile","document-presente.pdf","-o",str(out/"reception-relue.pdf"),str(receipt)],check=True)
    decisions(out/"reception-relue.pdf",True,False)
    button("Marquer comme remis au client").click()
    expect(button("Marquer comme remis au client")).to_have_count(0)
    assert download("Télécharger le rapport PDF","remise.pdf").read_bytes()==receipt.read_bytes()
    button("Créer une nouvelle version").click()
    expect(page.get_by_label("Réserves",exact=True)).to_be_enabled()
    expect(button("Faire signer la réception sur place")).to_be_visible()
    for web,social in [(False,False),(False,True),(True,True)]:
        button("Faire signer la réception sur place").click()
        sign((web,social))
        decisions(download("Télécharger le rapport PDF",f"choix-{web}-{social}.pdf"),web,social)
        button("Créer une nouvelle version").click()
    browser.close()
print("Tracé tactile, consentement, devis signé, PDF identique, réception avec réserves et nouvelle version vérifiés.")
