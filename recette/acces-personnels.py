"""Recette Chromium + PostgreSQL local. Exécuter après npm run build:cloud."""

import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
from playwright.sync_api import sync_playwright, expect

users = ["artisan@example.invalid", "bureau@example.invalid"]
invitations = {email: secrets.token_urlsafe(32) for email in users}
config = {
    "members": {
        e: hashlib.sha256(i.encode()).hexdigest() for e, i in invitations.items()
    }
}
at = Path(__file__).resolve().parents[1]
server = subprocess.Popen(
    ["node", "recette/serveur-acces.mjs"],
    cwd=at,
    env={
        **os.environ,
        "OLIMP_TEST_MEMBERS": json.dumps(config),
        "OLIMP_ACCESS_KEY": secrets.token_urlsafe(32),
    },
    stdout=subprocess.PIPE,
    text=True,
)
origin = server.stdout.readline().strip()
assert origin.startswith("http://localhost:")
password = secrets.token_urlsafe(20)


def button(p, name):
    return p.get_by_role("button", name=name, exact=True)


def field(p, name):
    return p.get_by_label(name, exact=True)


def webauthn(context, page):
    cdp = context.new_cdp_session(page)
    cdp.send("WebAuthn.enable")
    aid = cdp.send(
        "WebAuthn.addVirtualAuthenticator",
        {
            "options": {
                "protocol": "ctap2",
                "transport": "internal",
                "ctap2Version": "ctap2_1",
                "hasResidentKey": True,
                "hasUserVerification": True,
                "isUserVerified": True,
                "automaticPresenceSimulation": True,
            }
        },
    )["authenticatorId"]
    return cdp, aid


def enroll(p, email):
    button(p, "Première connexion avec mon invitation").click()
    field(p, "Adresse e-mail invitée").fill(email)
    field(p, "Code personnel d’invitation").fill(invitations[email])
    button(p, "Enregistrer ma clé d’accès").click()
    expect(p.get_by_text("Ta clé d’accès est enregistrée.", exact=False)).to_be_visible(
        timeout=12000
    )


def identify(p):
    button(p, "Vérifier mon identité").click()
    expect(field(p, "Phrase de passe")).to_be_visible(timeout=15000)


def new_page(browser, email=None):
    ctx = browser.new_context(accept_downloads=True)
    p = ctx.new_page()
    p.set_default_timeout(10000)
    auth = webauthn(ctx, p)
    p.goto(origin)
    button(p, "Ouvrir mon atelier privé").click()
    if email:
        enroll(p, email)
    return ctx, p, auth


try:
    with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        b = pw.chromium.launch(
            executable_path=os.getenv("CHROMIUM", "/usr/bin/chromium"),
            args=["--no-sandbox"],
        )
        a, p, (cdp, aid) = new_page(b, users[0])
        identify(p)
        field(p, "Phrase de passe").fill(password)
        field(p, "Confirmer la phrase de passe").fill(password)
        button(p, "Créer mon atelier").click()
        p.locator("nav").get_by_role("button", name="Réglages").click()
        field(p, "Phrase actuelle du coffre").fill(password)
        with p.expect_download(timeout=20000) as dl:
            button(p, "Télécharger ma fiche de secours").click()
        backup = Path(tmp) / "perso.olimp-secours"
        dl.value.save_as(backup)
        assert password not in backup.read_text()
        # The second authorised identity can read the shared vault, but not the first person's recovery file.
        c, q, _ = new_page(b, users[1])
        identify(q)
        q.get_by_text("Phrase de passe oubliée", exact=True).click()
        field(q, "Ma fiche de secours").set_input_files(str(backup))
        button(q, "Retrouver ma phrase").click()
        expect(q.get_by_role("alert")).to_contain_text("autre compte")
        field(q, "Phrase de passe").fill(password)
        button(q, "Relier cet appareil").click()
        expect(button(q, "Nouveau chantier")).to_be_visible()
        # Transfer the test authenticator to a third empty browser profile, like a synced passkey.
        cred = cdp.send("WebAuthn.getCredentials", {"authenticatorId": aid})[
            "credentials"
        ][0]
        x, r, (cdp2, aid2) = new_page(b)
        cdp2.send(
            "WebAuthn.addCredential", {"authenticatorId": aid2, "credential": cred}
        )
        identify(r)
        r.get_by_text("Phrase de passe oubliée", exact=True).click()
        field(r, "Ma fiche de secours").set_input_files(str(backup))
        button(r, "Retrouver ma phrase").click()
        expect(field(r, "Phrase de passe")).to_have_value(password)
        button(r, "Relier cet appareil").click()
        expect(button(r, "Nouveau chantier")).to_be_visible()
        # Reject the previous shared bearer and a non-invited address.
        deny = b.new_context()
        assert (
            deny.request.get(
                origin + "/api/coffre", headers={"Authorization": "Bearer " + "x" * 32}
            ).status
            == 401
        )
        assert (
            deny.request.post(
                origin + "/api/access",
                headers={"Origin": origin},
                data={
                    "action": "register-options",
                    "email": "other@example.invalid",
                    "invitation": invitations[users[0]],
                },
            ).status
            == 403
        )
        assert (
            deny.request.post(
                origin + "/api/access",
                headers={"Origin": origin},
                data={
                    "action": "register-options",
                    "email": users[0],
                    "invitation": invitations[users[0]],
                },
            ).status
            == 409
        )
        # The enrolled device verifies its authenticator locally when offline.
        r.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        r.wait_for_function("navigator.serviceWorker.controller!==null")
        x.set_offline(True)
        r.reload()
        identify(r)
        field(r, "Phrase de passe").fill(password)
        button(r, "Déverrouiller").click()
        expect(button(r, "Nouveau chantier")).to_be_visible()
        print(
            "OK deux membres, invitations uniques, refus tiers, récupération personnelle, nouvel appareil et vérification hors ligne."
        )
        b.close()
finally:
    server.terminate()
    server.wait(timeout=15)
