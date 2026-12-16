import React, { useEffect, useRef, useState } from "react";
import { Camera, Minus, Plus, LocateFixed } from "lucide-react";
import { Button, Modal } from "./ui";
import { geocoder } from "./geo";
import { ATTRIBUTION, tuileDe, tuilesVisibles } from "./orthophoto";

/* Vue aérienne IGN d'une adresse, à cadrer du doigt.
   On la fait glisser, on zoome, et « Capturer » range exactement ce qui est à
   l'écran dans les photos du chantier. Fond BD ORTHO 20 cm, sans clé ;
   l'attribution est brûlée dans chaque capture. */

const TUILE = 256;
const ZOOM_MIN = 16;
const ZOOM_MAX = 19;

export function VueAerienne({ adresse, onCapture, close }) {
  const [point, setPoint] = useState(null),
    [z, setZ] = useState(ZOOM_MAX),
    [centre, setCentre] = useState(null), // pixels monde au zoom z
    [taille, setTaille] = useState({ l: 600, h: 420 }),
    [etat, setEtat] = useState("Recherche de l’adresse…"),
    [captures, setCaptures] = useState(0);
  const cadre = useRef(null),
    glisse = useRef(null),
    doigts = useRef(new Map());

  useEffect(() => {
    let vivant = true;
    geocoder(adresse).then((p) => {
      if (!vivant) return;
      if (!p) return setEtat("Adresse introuvable, ou pas de réseau. Vérifiez l’adresse et la connexion, puis rouvrez la vue.");
      setPoint(p);
      const t = tuileDe(p.lon, p.lat, ZOOM_MAX);
      setCentre({ x: t.x * TUILE, y: t.y * TUILE });
      setEtat("");
    });
    return () => {
      vivant = false;
    };
  }, [adresse]);

  useEffect(() => {
    const el = cadre.current;
    if (!el) return;
    const mesure = () => setTaille({ l: el.clientWidth, h: el.clientHeight });
    mesure();
    const ro = new ResizeObserver(mesure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [point]);

  function zoomer(sens) {
    const nz = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z + sens));
    if (nz === z || !centre) return;
    const f = 2 ** (nz - z);
    setCentre({ x: centre.x * f, y: centre.y * f });
    setZ(nz);
  }
  function recentrer() {
    if (!point) return;
    const t = tuileDe(point.lon, point.lat, ZOOM_MAX);
    setZ(ZOOM_MAX);
    setCentre({ x: t.x * TUILE, y: t.y * TUILE });
  }

  // Un doigt fait glisser la vue ; deux doigts qui s'écartent zooment.
  function down(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    doigts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (doigts.current.size === 1) glisse.current = { x: e.clientX, y: e.clientY };
    else glisse.current = { ecart: ecartDoigts() };
  }
  function ecartDoigts() {
    const [a, b] = [...doigts.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
  function move(e) {
    if (!doigts.current.has(e.pointerId) || !glisse.current) return;
    doigts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (doigts.current.size >= 2) {
      const ecart = ecartDoigts();
      if (glisse.current.ecart && ecart / glisse.current.ecart > 1.35) {
        zoomer(1);
        glisse.current = { ecart };
      } else if (glisse.current.ecart && ecart / glisse.current.ecart < 0.74) {
        zoomer(-1);
        glisse.current = { ecart };
      }
      return;
    }
    const dx = e.clientX - glisse.current.x,
      dy = e.clientY - glisse.current.y;
    glisse.current = { x: e.clientX, y: e.clientY };
    setCentre((c) => c && { x: c.x - dx, y: c.y - dy });
  }
  function up(e) {
    doigts.current.delete(e.pointerId);
    const reste = [...doigts.current.values()][0];
    glisse.current = reste ? { x: reste.x, y: reste.y } : null;
  }
  function molette(e) {
    if (Math.abs(e.deltaY) < 4) return;
    zoomer(e.deltaY < 0 ? 1 : -1);
  }

  async function capturer() {
    if (!centre) return;
    const { l, h } = taille;
    const canvas = document.createElement("canvas");
    const echelle = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(l * echelle);
    canvas.height = Math.round(h * echelle);
    const ctx = canvas.getContext("2d");
    ctx.scale(echelle, echelle);
    ctx.fillStyle = "#e9e4da";
    ctx.fillRect(0, 0, l, h);
    const images = cadre.current.querySelectorAll("img[data-tuile]");
    for (const img of images) {
      if (!img.complete || !img.naturalWidth) continue;
      ctx.drawImage(img, Number(img.dataset.gauche), Number(img.dataset.haut), TUILE, TUILE);
    }
    ctx.font = "600 11px sans-serif";
    const largeur = ctx.measureText(ATTRIBUTION).width + 14;
    ctx.fillStyle = "rgba(0,0,0,.6)";
    ctx.fillRect(l - largeur - 6, h - 22, largeur, 16);
    ctx.fillStyle = "#fff";
    ctx.fillText(ATTRIBUTION, l - largeur + 1, h - 10);
    let data;
    try {
      data = canvas.toDataURL("image/jpeg", 0.88);
    } catch {
      setEtat("Capture impossible : la vue n’a pas fini de charger. Réessayez dans un instant.");
      return;
    }
    await onCapture({
      data,
      nom: "Vue aérienne IGN · " + (point?.label || adresse),
    });
    setCaptures((n) => n + 1);
  }

  const tuiles = centre ? tuilesVisibles(centre, z, taille.l, taille.h) : [];
  return (
    <Modal title="Vue aérienne du toit" close={close} wide>
      <div className="form-body">
      <p className="vue-aerienne-aide">
        Faites glisser la vue avec le doigt, rapprochez ou éloignez, puis
        « Capturer cette vue » : la photo rejoint celles du chantier.
      </p>
      <div className="vue-aerienne">
        <div
          className="vue-aerienne-cadre"
          ref={cadre}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onWheel={molette}
          role="img"
          aria-label={"Vue aérienne IGN de " + (point?.label || adresse)}
        >
          {etat && <p className="vue-aerienne-etat">{etat}</p>}
          {tuiles.map((t) => (
            <img
              key={z + "/" + t.x + "/" + t.y}
              data-tuile
              data-gauche={t.gauche}
              data-haut={t.haut}
              src={t.url}
              crossOrigin="anonymous"
              alt=""
              draggable={false}
              style={{ left: t.gauche, top: t.haut }}
            />
          ))}
          {centre && <span className="vue-aerienne-mire" aria-hidden="true" />}
          <small className="vue-aerienne-credit">{ATTRIBUTION}</small>
        </div>
        <div className="vue-aerienne-outils">
          <Button icon={Plus} variant="subtle" onClick={() => zoomer(1)} disabled={z >= ZOOM_MAX}>
            Plus près
          </Button>
          <Button icon={Minus} variant="subtle" onClick={() => zoomer(-1)} disabled={z <= ZOOM_MIN}>
            Plus loin
          </Button>
          <Button icon={LocateFixed} variant="subtle" onClick={recentrer} disabled={!point}>
            Recentrer
          </Button>
        </div>
      </div>
      <div className="vue-aerienne-action">
        <Button icon={Camera} onClick={capturer} disabled={!centre}>
          Capturer cette vue
        </Button>
        {captures > 0 && (
          <span role="status" className="vue-aerienne-ok">
            {captures === 1
              ? "1 capture rangée dans les photos du chantier"
              : captures + " captures rangées dans les photos du chantier"}
          </span>
        )}
      </div>
      </div>
    </Modal>
  );
}
