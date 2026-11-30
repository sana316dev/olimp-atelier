"""Vérifie les commandes de l’accueil avec les effets visuels activés."""
import os

from playwright.sync_api import expect, sync_playwright


def verifier_accueil(navigateur, largeur, mouvement_reduit=False):
    page = navigateur.new_page(
        viewport={"width": largeur, "height": 860},
        reduced_motion="reduce" if mouvement_reduit else "no-preference",
    )
    try:
        page.goto(os.environ.get("OLIMP_RECETTE_URL", "http://127.0.0.1:3210"))
        expect(page.locator(".thumb-paper canvas[data-rendered=true]")).to_have_count(3)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if mouvement_reduit:
            assert page.locator(".capture-bar").evaluate(
                "(el) => getComputedStyle(el, '::after').animationName"
            ) == "none"
        for nom in ["Commande vocale", "Ajouter des photos", "Ouvrir le chantier"]:
            page.get_by_role("button", name=nom, exact=True).click(trial=True, timeout=4000)
        page.locator(".doc-tile.devis").click()
        expect(page.locator(".pdf-stage canvas[data-rendered=true]")).to_be_visible()
        page.get_by_role("button", name="Fermer", exact=True).click()
    finally:
        page.close()


with sync_playwright() as outils:
    navigateur = outils.chromium.launch(
        executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"),
        args=["--no-sandbox"],
    )
    try:
        for largeur in [1440, 390, 320]:
            verifier_accueil(navigateur, largeur)
        verifier_accueil(navigateur, 1440, mouvement_reduit=True)
    finally:
        navigateur.close()
print("Accueil, commandes, documents et préférence de mouvement vérifiés.")
