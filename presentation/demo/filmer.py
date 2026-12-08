"""Filme la démo de l'app (données fictives) en 9:16, image par image.

Les écrans sont ceux de la vraie application (build de démonstration). Un
curseur de toucher est dessiné par-dessus ; le défilement est piloté image par
image pour rester fluide même sur une machine lente.

Usage : npm run build:demo && python3 presentation/demo/filmer.py /tmp/olimp-demo
"""
import json
import http.server
import shutil
import sys
import threading
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ICI = Path(__file__).resolve().parent
DIST = ICI.parent.parent / "dist-demo"
SORTIE = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/olimp-demo")
FPS = 30
shutil.rmtree(SORTIE, ignore_errors=True)
SORTIE.mkdir(parents=True)


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(DIST), **k)

    def log_message(self, *a):
        pass

    def do_GET(self):
        # Le client fictif de la démo est renommé pour le film, y compris dans
        # les PDF dessinés par l'app (le texte de la page n'y suffirait pas).
        if self.path.split("?")[0] in ("/", "/index.html"):
            html = (DIST / "index.html").read_text(encoding="utf-8")
            corps = html.replace("Camille Rivière", "Claire Morel").encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(corps)))
            self.end_headers()
            self.wfile.write(corps)
            return
        super().do_GET()


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8773), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()

# Nom du client fictif remplacé à l'écran, légende et curseur ajoutés par-dessus.
INIT = r"""
(() => {
  const remplacer = (n) => {
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    let t; while ((t = w.nextNode())) if (t.nodeValue.includes('Camille')) t.nodeValue = t.nodeValue.replace(/Camille Rivi[eè]re/g, 'Claire Morel').replace(/Camille/g, 'Claire');
    document.querySelectorAll('input,textarea').forEach(i => { if (i.value && i.value.includes('Camille')) i.value = i.value.replace(/Camille Rivi[eè]re/g, 'Claire Morel'); });
  };
  new MutationObserver(() => remplacer(document.body)).observe(document, { subtree: true, childList: true, characterData: true });
  window.__demo = {
    remplacer: () => remplacer(document.body),
    legende(txt) {
      let b = document.getElementById('__leg');
      if (!b) {
        b = document.createElement('div'); b.id = '__leg';
        b.style.cssText = 'position:fixed;inset:auto 16px 22px 16px;margin:0;border:0;width:auto;z-index:2147483647;background:rgba(21,24,28,.92);color:#fff;font:600 19px/1.3 Inter,system-ui,sans-serif;padding:16px 20px;border-radius:18px;box-shadow:0 10px 30px rgba(0,0,0,.25);pointer-events:none;transition:none';
        b.setAttribute('popover', 'manual'); document.body.appendChild(b);
      }
      // Couche supérieure : au-dessus des fenêtres ouvertes de l'app.
      if (b.matches(':popover-open')) b.hidePopover();
      b.textContent = txt || ''; if (txt) b.showPopover();
    },
    doigt(x, y, r) {
      let d = document.getElementById('__doigt');
      if (!d) {
        d = document.createElement('div'); d.id = '__doigt';
        d.style.cssText = 'position:fixed;inset:auto;padding:0;overflow:visible;z-index:2147483646;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.55);border:3px solid rgba(21,24,28,.75);pointer-events:none;box-shadow:0 0 0 0 rgba(196,103,58,.5)';
        d.setAttribute('popover', 'manual'); document.body.appendChild(d);
      }
      if (d.matches(':popover-open')) d.hidePopover();
      if (x == null) return;
      d.showPopover(); d.style.left = x + 'px'; d.style.top = y + 'px';
      d.style.boxShadow = `0 0 0 ${r || 0}px rgba(196,103,58,${r ? .45 * (1 - r / 30) : 0})`;
      d.style.transform = `scale(${r ? 0.85 : 1})`;
    },
    defileur() {
      const d = document.querySelector('dialog[open]');
      if (d && d.scrollHeight > d.clientHeight + 20) return d;
      return document.scrollingElement;
    },
  };
})();
"""

n = 0
derniere = None


def image(p):
    global n, derniere
    p.evaluate("window.__demo.remplacer()")
    chemin = SORTIE / f"{n:05d}.jpg"
    p.screenshot(path=str(chemin), type="jpeg", quality=92)
    derniere = chemin
    n += 1


JALONS = []
def jalon(nom):
    if not any(j[0] == nom for j in JALONS): JALONS.append((nom, n))


def tenir(secondes):
    """Répète la dernière image (rien ne bouge à l'écran)."""
    global n
    for _ in range(int(secondes * FPS)):
        shutil.copy(derniere, SORTIE / f"{n:05d}.jpg")
        n += 1


def fondu(p, action, duree=0.35):
    """Enchaîne sur un nouvel écran par un fondu enchaîné."""
    global n
    avant = Image.open(derniere).convert("RGB")
    action()
    p.wait_for_timeout(900)
    p.evaluate("window.__demo.remplacer()")
    tmp = SORTIE / "_apres.jpg"
    p.screenshot(path=str(tmp), type="jpeg", quality=92)
    apres = Image.open(tmp).convert("RGB")
    k = int(duree * FPS)
    for i in range(1, k + 1):
        Image.blend(avant, apres, i / k).save(SORTIE / f"{n:05d}.jpg", quality=92)
        n += 1
    tmp.unlink()
    image(p)


def defiler(p, vers, duree):
    depart = p.evaluate("window.__demo.defileur().scrollTop")
    k = int(duree * FPS)
    for i in range(1, k + 1):
        x = i / k
        e = 4 * x ** 3 if x < .5 else 1 - (-2 * x + 2) ** 3 / 2
        p.evaluate(f"window.__demo.defileur().scrollTop = {depart + (vers - depart) * e}")
        image(p)


def toucher(p, cible):
    """Le doigt glisse vers la cible, appuie, puis l'app réagit."""
    cible.scroll_into_view_if_needed()
    bb = cible.bounding_box()
    x1, y1 = bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2
    x0, y0 = 300, 820
    for i in range(1, 13):
        e = 1 - (1 - i / 12) ** 3
        p.evaluate(f"window.__demo.doigt({x0 + (x1 - x0) * e}, {y0 + (y1 - y0) * e}, 0)")
        image(p)
    for r in (6, 12, 18, 24):
        p.evaluate(f"window.__demo.doigt({x1}, {y1}, {r})")
        image(p)
    p.evaluate("window.__demo.doigt(null)")
    fondu(p, lambda: cible.click())


with sync_playwright() as pw:
    nav = pw.chromium.launch(executable_path="/usr/bin/google-chrome",
                             args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
    ctx = nav.new_context(viewport={"width": 540, "height": 960}, device_scale_factor=2, locale="fr-FR")
    ctx.add_init_script(INIT)
    p = ctx.new_page()
    p.goto("http://localhost:8773/index.html")
    p.wait_for_timeout(2500)
    btn = lambda nom, exact=False: p.get_by_role("button", name=nom, exact=exact).first

    jalon("1")
    # 1. Accueil
    p.evaluate("window.__demo.legende('Tout l’atelier sur un écran : chantiers, sommes à encaisser, relances.')")
    image(p); tenir(2.2)
    jalon("1")
    # 2. Chantier
    p.evaluate("window.__demo.legende('Chaque chantier : fiche, photos, devis et rapports au même endroit.')")
    toucher(p, btn("Ouvrir le chantier")); tenir(1.6)
    jalon("2")
    # 3. Devis
    p.evaluate("window.__demo.legende('Devis chiffré : main-d’œuvre, matériaux, frais, TVA.')")
    toucher(p, btn("Devis et factures")); tenir(0.6)
    toucher(p, p.get_by_text("Devis · D-2026-0048").first)
    p.evaluate("window.__demo.legende('Devis chiffré : main-d’œuvre, matériaux, frais, TVA.')"); image(p); tenir(1.0)
    defiler(p, 260, 1.2); tenir(0.8)
    defiler(p, 760, 1.4); tenir(1.4)
    defiler(p, 0, 0.6)
    jalon("3")
    # 4. Aperçu PDF
    p.evaluate("window.__demo.legende('Le PDF est prêt à envoyer, ou à faire signer sur place.')")
    toucher(p, btn("Aperçu du PDF"))
    p.evaluate("window.__demo.legende('Le PDF est prêt à envoyer, ou à faire signer sur place.')"); image(p); tenir(2.2)
    jalon("4")
    # 5. Rapport de fin de travaux, côté particulier.
    p.keyboard.press("Escape"); p.wait_for_timeout(300); p.keyboard.press("Escape"); p.wait_for_timeout(400)
    p.evaluate("window.__demo.legende('Pour le particulier : rapport de fin de travaux, photos avant et après.')")
    fondu(p, lambda: btn("Rapports et pièces").click()); tenir(0.5)
    toucher(p, btn("Aperçu du rapport Fin de travaux"))
    p.evaluate("window.__demo.legende('Pour le particulier : rapport de fin de travaux, photos avant et après.')"); image(p); tenir(2.6)
    jalon("5bis")
    # 6. La marge du chantier (7 décembre) : le bilan du chantier professionnel.
    p.keyboard.press("Escape"); p.wait_for_timeout(400)
    leg = "Marge du chantier : fourniture, main-d’œuvre, achats et marge, dans l’atelier seulement."
    p.evaluate(f"window.__demo.legende('{leg}')")

    def vers_chantier_pro():
        p.goto("http://localhost:8773/index.html"); p.wait_for_timeout(1500)
        btn("Ouvrir le chantier").click(); p.wait_for_timeout(600)
        btn("Tous les chantiers").click(); p.wait_for_timeout(600)
        p.get_by_text("Dépôt du Pontet").first.click(); p.wait_for_timeout(800)
        p.evaluate(f"window.__demo.legende('{leg}')")
    fondu(p, vers_chantier_pro); tenir(0.6)
    y_marge = p.evaluate("""(() => { const e = [...document.querySelectorAll('h2,h3')].find(x => /Marge du chantier/.test(x.textContent));
        const d = window.__demo.defileur(); return e ? e.getBoundingClientRect().top - (d === document.scrollingElement ? 0 : d.getBoundingClientRect().top) + d.scrollTop - 90 : 0; })()""")
    defiler(p, y_marge, 1.4); tenir(2.6)

    jalon("5")
    # 7. Suivi professionnel : la vue des fenêtres de toit et de la ligne de vie.
    leg = "Suivi pro : la ligne de vie se trace sur le plan, les supports se placent seuls."
    p.evaluate(f"window.__demo.legende('{leg}')")

    def vers_suivi():
        p.evaluate("window.__demo.defileur().scrollTop = 0")
        p.get_by_text("Suivi professionnel").first.click(); p.wait_for_timeout(600)
        p.evaluate(f"window.__demo.legende('{leg}')")
    fondu(p, vers_suivi); tenir(0.8)
    toucher(p, btn("Modifier", exact=True))
    p.evaluate(f"window.__demo.legende('{leg}')"); image(p)

    def y_de(sel, rang=0):
        return p.evaluate(f"""(() => {{ const d = window.__demo.defileur(); const e = d.querySelectorAll('{sel}')[{rang}];
            return e ? e.getBoundingClientRect().top - (d === document.scrollingElement ? 0 : d.getBoundingClientRect().top) + d.scrollTop : 0; }})()""")

    def vue(n):
        p.locator("dialog[open] button").filter(has_text=f"Vue {n}").first.dispatch_event("click")
        p.wait_for_timeout(700)

    fondu(p, lambda: vue(3)); tenir(0.4)
    defiler(p, y_de(".pro-plan svg") - 120, 1.4); tenir(2.2)
    jalon("6")
    leg = "Fenêtres de toit et volets solaires : la liste du matériel se fait toute seule."
    p.evaluate(f"window.__demo.legende('{leg}')")
    defiler(p, y_de(".eq-panneau") - 20, 1.4); tenir(2.4)
    jalon("7")
    # 8. Sortie de poêle : fiche et contrôle du débouché.
    leg = "Sortie de poêle : abergement, chapeau, hauteur du conduit contrôlée (DTU 24.1)."
    p.evaluate(f"window.__demo.legende('{leg}')")
    def vers_vue4():
        vue(4)
        p.evaluate(f"window.__demo.defileur().scrollTop = {y_de('.pro-plan svg') - 120}")
    fondu(p, vers_vue4); tenir(1.8)
    p.locator("dialog[open] .eq-detail button").first.dispatch_event("click"); p.wait_for_timeout(400)
    defiler(p, y_de(".eq-debouche") - 330, 1.5); tenir(2.6)
    jalon("8")
    # 9. Le rapport pro qui en sort.
    p.keyboard.press("Escape"); p.wait_for_timeout(500)
    leg = "Le rapport pro : plans annotés, photos du chantier, équipements, nomenclature."
    p.evaluate(f"window.__demo.legende('{leg}')")
    fondu(p, lambda: None)
    toucher(p, btn("Aperçu du suivi"))
    p.evaluate(f"window.__demo.legende('{leg}')"); image(p); tenir(1.6)
    courante = [1]
    for page, duree in ((6, 1.8), (7, 2.0), (10, 2.4)):
        def aller(page=page):
            while courante[0] < page:
                btn("Page suivante").click(); p.wait_for_timeout(250); courante[0] += 1
            p.evaluate(f"window.__demo.legende('{leg}')")
        fondu(p, aller); tenir(duree)
    nav.close()
(SORTIE / "jalons.json").write_text(json.dumps(JALONS))
print(n, "images,", round(n / FPS, 1), "s, dans", SORTIE)
