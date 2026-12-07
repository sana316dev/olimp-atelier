import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Field, Files, readAttachment } from "./ui";
import {
  PENTE_MAX,
  decalerReperes,
  measureKinds,
  markColors,
  measureText,
  metresPerPixel,
  penteValide,
  horsCadre,
  shapeAmount,
} from "./roof-measure";
import { euro, uid } from "./model";
import { prixOuvrage, recapPrix } from "./prix";
import { geocoder } from "./geo";
import {
  COULEURS_EQUIPEMENT,
  DessinEquipement,
  DetailEquipement,
  FicheFenetre,
  FicheLigne,
  FicheSortie,
  PanneauEquipements,
} from "./equipements-ui";
import { FENETRE_DEFAUT, LIGNE_DEFAUT, NATURES, SORTIE_DEFAUT } from "./equipements";
import { orthophoto } from "./orthophoto";

export const ANGLES = [
  { nom: "Vue initiale", dx: 0, dy: 0 },
  { nom: "Nord", dx: 0, dy: 40 },
  { nom: "Est", dx: 40, dy: 0 },
  { nom: "Sud", dx: 0, dy: -40 },
];

/**
 * Même toiture vue depuis un autre angle : l'orthophoto est rechargée autour
 * d'un point décalé (dx vers l'est, dy vers le nord, en mètres) et les repères
 * suivent la toiture. Sert au bouton d'angle comme à la création des trois
 * vues d'un coup.
 */
export async function vueDecalee(plan, dx, dy, adresse = "") {
  if (!plan.centre) throw Error("Charge d’abord une orthophoto IGN.");
  const lat = plan.centre.lat + dy / 111320,
    lon =
      plan.centre.lon +
      dx / (111320 * Math.cos((plan.centre.lat * Math.PI) / 180)),
    photo = await orthophoto({ lon, lat }),
    metres = photo.width * photo.metresParPixel;
  const mpp =
    plan.reference?.metres && plan.width
      ? plan.reference.metres / plan.width
      : photo.metresParPixel;
  return {
    ...plan,
    image: photo.image,
    width: photo.width,
    height: photo.height,
    centre: { lon, lat },
    source:
      photo.attribution +
      " · " +
      (plan.adresse || adresse) +
      " · " +
      metres.toFixed(0) +
      " m de large",
    reference: {
      points: [
        { x: 0, y: Math.round(photo.height / 2) },
        { x: photo.width, y: Math.round(photo.height / 2) },
      ],
      metres: Number(metres.toFixed(1)),
    },
    echelleAuto: true,
    decalage: {
      dx: (plan.decalage?.dx || 0) + dx,
      dy: (plan.decalage?.dy || 0) + dy,
    },
    marks: decalerReperes(plan.marks, dx, dy, mpp),
  };
}
import { ZOOM_MAX, deplacerVue, fenetre, pointImage, zoomerVue } from "./plan-zoom";

/**
 * Encode un canvas en WebP : à qualité comparable, une photo de toiture pèse
 * deux à trois fois moins qu'en JPEG, ce qui rend du quota sur l'appareil et
 * allège l'archive de suivi. Un navigateur sans encodage WebP retombe sur le
 * JPEG plutôt que de produire une image cassée.
 */
export function encoderImage(canvas, qualite = 0.82) {
  const webp = canvas.toDataURL("image/webp", qualite);
  return webp.startsWith("data:image/webp")
    ? webp
    : canvas.toDataURL("image/jpeg", Math.min(0.9, qualite + 0.04));
}

// Les plans gardent 1800 px pour rester lisibles à l'étalonnage ; les photos
// jointes sont réduites à 1280 px, assez pour un PDF et bien plus légères.
export async function planImage(file, max = 1800) {
  if (!["image/jpeg", "image/webp", "image/png"].includes(file.type))
    throw Error("Choisis une image JPEG, PNG ou WebP.");
  const original = await readAttachment(file);
  const img = new Image();
  img.src = original.data;
  await img.decode();
  const ratio = Math.min(
    1,
    max / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return {
    image: encoderImage(canvas, 0.86),
    width: canvas.width,
    height: canvas.height,
  };
}

export function PlanEditor({ plan, onChange, adresse }) {
  const [address, setAddress] = useState(plan.adresse || adresse || ""),
    [ortho, setOrtho] = useState(false),
    [fondOpen, setFondOpen] = useState(true);
  const [fiche, setFiche] = useState(null);
  const [kind, setKind] = useState("point"),
    [points, setPoints] = useState([]),
    [enchainer, setEnchainer] = useState(false),
    [label, setLabel] = useState(""),
    [length, setLength] = useState(""),
    [pente, setPente] = useState(""),
    [error, setError] = useState(""),
    [cursor, setCursor] = useState(null),
    [loading, setLoading] = useState(false),
    [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const planRef = useRef(null);
  // Cadre la vue sur les repères posés : sur l'orthophoto, une maison ne fait
  // que quelques dizaines de pixels, les repères y sont illisibles à 100 %.
  function cadrerToiture() {
    const pts = (plan.marks || []).flatMap((m) => m.points);
    if (!pts.length || !plan.width) return;
    const x0 = Math.min(...pts.map((p) => p.x)),
      x1 = Math.max(...pts.map((p) => p.x)),
      y0 = Math.min(...pts.map((p) => p.y)),
      y1 = Math.max(...pts.map((p) => p.y));
    const cote = Math.max(x1 - x0, ((y1 - y0) * plan.width) / plan.height) * 1.35;
    const z = Math.max(1, Math.min(ZOOM_MAX, plan.width / Math.max(cote, 1)));
    const w = plan.width / z,
      h = plan.height / z;
    setView({ z, x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2 });
  }

  // L'adresse du site est souvent saisie après l'ouverture de la vue : tant
  // que le champ d'orthophoto n'a pas été modifié à la main, il la suit. Un
  // plan déjà étalonné garde son adresse propre.
  const addressManuel = useRef(Boolean(plan.adresse));
  useEffect(() => {
    if (!addressManuel.current) setAddress(adresse || "");
  }, [adresse]);
  const geste = useRef({
    points: new Map(),
    distance: 0,
    depart: null,
    bouge: false,
  });
  const change = (key, value) => onChange({ ...plan, [key]: value });
  // Les outils d'équipement tracent comme les outils de base : une ligne de vie
  // est une longueur, une fenêtre de toit un repère ; la fiche s'y ajoute.
  const base = { ldv: "line", fenetre: "point", sortie: "point" }[kind] || kind;
  // La vue ne change que le cadrage : les points restent en pixels image, donc
  // les mètres, les surfaces et l'étalonnage ne bougent pas en zoomant.
  const f = fenetre(view, plan.width || 1, plan.height || 1);
  // Le curseur clavier part du centre de la vue : après un zoom, le centre de
  // l'image peut être hors écran et Entrée poserait un point invisible.
  const viseur = {
    x: Math.round(f.x + f.width / 2),
    y: Math.round(f.y + f.height / 2),
  };
  const center = cursor || viseur;
  useEffect(() => {
    const svg = planRef.current;
    if (!svg) return;
    function roue(e) {
      e.preventDefault();
      const box = svg.getBoundingClientRect();
      zoomer(
        Math.exp(-e.deltaY * 0.0015),
        (e.clientX - box.left) / box.width,
        (e.clientY - box.top) / box.height,
      );
    }
    svg.addEventListener("wheel", roue, { passive: false });
    return () => svg.removeEventListener("wheel", roue);
  }, [plan.width, plan.height]);
  function pick(p) {
    setError("");
    setPoints((prev) =>
      base === "point"
        ? [p]
        : base === "scale" && prev.length >= 2
          ? [p]
          : [...prev, p],
    );
  }
  function add() {
    if (kind === "scale") {
      const reference = { points, metres: Number(length) };
      if (!Number.isFinite(reference.metres) || !metresPerPixel(reference))
        return setError(
          "Place deux points distincts et indique leur distance réelle en mètres.",
        );
      change("reference", reference);
    } else {
      const nom =
        label.trim() ||
        { ldv: "Ligne de vie", fenetre: "Fenêtre de toit", sortie: NATURES[fiche?.nature]?.court || "Sortie de toit" }[kind] ||
        "";
      if (!nom || !shapeAmount(base, points))
        return setError(
          "Nomme l’ouvrage et vérifie le tracé. Une surface demande au moins trois sommets et un contour sans croisement.",
        );
      if (
        kind === "area" &&
        pente.trim() &&
        !penteValide(pente.replace(",", "."))
      )
        return setError(
          "Indique une pente entre 0 et " +
            PENTE_MAX +
            " %, ou laisse le champ vide.",
        );
      const n = Math.max(0, ...plan.marks.map((m) => m.number)) + 1;
      change("marks", [
        ...plan.marks,
        {
          id: uid(),
          number: n,
          kind: base,
          label: nom,
          points,
          ...(fiche && (kind === "ldv" || kind === "fenetre" || kind === "sortie") ? { equipement: fiche } : {}),
          ...(kind === "area" && pente.trim()
            ? { pente: Number(pente.replace(",", ".")) }
            : {}),
        },
      ]);
      // Enchaîner garde le nom pour le repère suivant : cinq translucides
      // identiques se posent sans retaper l'étiquette à chaque fois.
      if (!enchainer) setLabel("");
    }
    setPoints([]);
    setError("");
  }
  function renumeroter() {
    if (
      !confirm(
        "Renuméroter les " +
          plan.marks.length +
          " repères de 1 à " +
          plan.marks.length +
          " ? Les numéros déjà cités dans les constats ne suivront pas.",
      )
    )
      return;
    change(
      "marks",
      plan.marks.map((m, i) => ({ ...m, number: i + 1 })),
    );
  }
  function zoomer(facteur, fx, fy) {
    setView((v) => zoomerVue(v, facteur, fx, fy, plan.width, plan.height));
  }
  const ecart = (pts) =>
    Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  // Un doigt pose un point, deux doigts zooment, un glissement déplace la vue
  // dès qu'on est zoomé (le seuil de 4 px distingue un appui d'un geste).
  function commencerGeste(e) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const g = geste.current;
    g.points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.points.size === 1) {
      g.depart = { x: e.clientX, y: e.clientY };
      g.bouge = false;
    } else {
      g.depart = null;
      g.bouge = true;
      g.distance = ecart([...g.points.values()]);
    }
  }
  function suivreGeste(e) {
    const g = geste.current,
      avant = g.points.get(e.pointerId);
    if (!avant) return;
    g.points.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const doigts = [...g.points.values()],
      box = e.currentTarget.getBoundingClientRect();
    if (doigts.length === 2) {
      const d = ecart(doigts);
      if (g.distance > 0 && d > 0)
        zoomer(
          d / g.distance,
          ((doigts[0].x + doigts[1].x) / 2 - box.left) / box.width,
          ((doigts[0].y + doigts[1].y) / 2 - box.top) / box.height,
        );
      g.distance = d;
      return;
    }
    if (
      g.depart &&
      Math.hypot(e.clientX - g.depart.x, e.clientY - g.depart.y) > 4
    )
      g.bouge = true;
    if (!g.bouge || f.z <= 1) return;
    setView((v) =>
      deplacerVue(
        v,
        (-(e.clientX - avant.x) * f.width) / box.width,
        (-(e.clientY - avant.y) * f.height) / box.height,
        plan.width,
        plan.height,
      ),
    );
  }
  function finirGeste(e) {
    const g = geste.current,
      appui = g.points.size === 1 && !g.bouge;
    g.points.delete(e.pointerId);
    if (appui)
      pick(
        pointImage(
          { x: e.clientX, y: e.clientY },
          e.currentTarget.getBoundingClientRect(),
          view,
          plan.width,
          plan.height,
        ),
      );
    g.depart = null;
    g.distance = 0;
    g.bouge = g.points.size > 0;
  }
  function annulerGeste(e) {
    const g = geste.current;
    g.points.delete(e.pointerId);
    if (!g.points.size) {
      g.depart = null;
      g.distance = 0;
      g.bouge = false;
    }
  }
  // Les repères sont des coordonnées pixel : changer ou retirer le fond les
  // rend faux. On efface donc le tracé, après confirmation s'il existe.
  function viderTrace() {
    setPoints([]);
    setCursor(null);
    setLabel("");
    setError("");
  }
  function confirmerEffacement(action) {
    if (!plan.marks.length) return true;
    return confirm(
      action +
        " efface le tracé et les " +
        plan.marks.length +
        " repère(s) de cette vue : leurs coordonnées pixel n’ont plus de sens. Continuer ?",
    );
  }
  function retirerFond() {
    if (!confirmerEffacement("Retirer le fond")) return;
    onChange({
      ...plan,
      image: "",
      width: 0,
      height: 0,
      source: "",
      reference: null,
      echelleAuto: undefined,
      orientation: undefined,
      marks: [],
    });
    setAddress(plan.adresse || adresse || "");
    setFondOpen(false);
    setView({ x: 0, y: 0, z: 1 });
    viderTrace();
  }
  // Repérage sur l'orthophoto IGN : l'échelle est connue, donc le tracé se
  // mesure directement en mètres, sans étalonnage manuel.
  async function chargerOrtho() {
    if (ortho || !address.trim()) return;
    const remplace = Boolean(plan.image);
    if (remplace && !confirmerEffacement("Remplacer le fond")) return;
    setOrtho(true);
    setError("");
    try {
      const point = await geocoder(address.trim());
      if (!point) throw Error("Adresse introuvable. Précise la commune.");
      const photo = await orthophoto({ lon: point.lon, lat: point.lat });
      const metres = photo.width * photo.metresParPixel;
      onChange({
        ...plan,
        image: photo.image,
        width: photo.width,
        height: photo.height,
        adresse: address.trim(),
        source:
          photo.attribution +
          " · " +
          point.label +
          " · " +
          metres.toFixed(0) +
          " m de large",
        reference: {
          points: [
            { x: 0, y: Math.round(photo.height / 2) },
            { x: photo.width, y: Math.round(photo.height / 2) },
          ],
          metres: Number(metres.toFixed(1)),
        },
        echelleAuto: true,
        orientation: undefined,
        centre: { lon: point.lon, lat: point.lat },
        origine: { lon: point.lon, lat: point.lat },
        decalage: { dx: 0, dy: 0 },
        marks: remplace ? [] : plan.marks,
      });
      setFondOpen(false);
      setView({ x: 0, y: 0, z: 1 });
      viderTrace();
    } catch (e) {
      setError(
        e.message === "Tuile IGN indisponible"
          ? "Orthophoto IGN indisponible. Réessaie ou importe un plan."
          : e.message,
      );
    } finally {
      setOrtho(false);
    }
  }
  // L'adresse géocodée désigne souvent la rue, pas le bâtiment : quatre pas de
  // 20 m permettent de cadrer la toiture sans quitter l'orthophoto.
  // Changer d'angle : l'orthophoto glisse et les repères glissent avec elle,
  // pour désigner la même toiture d'un cadrage à l'autre.
  async function decalerOrtho(dx, dy) {
    if (!plan.centre || ortho) return;
    setOrtho(true);
    setError("");
    try {
      onChange(await vueDecalee(plan, dx, dy, plan.adresse || address.trim()));
      setView({ x: 0, y: 0, z: 1 });
      viderTrace();
    } catch (e) {
      setError(
        e.message === "Tuile IGN indisponible"
          ? "Orthophoto IGN indisponible. Réessaie ou importe un plan."
          : e.message,
      );
    } finally {
      setOrtho(false);
    }
  }
  // Trois cadrages nommés autour du point géocodé : la même toiture vue sous
  // trois angles, sans perdre les repères déjà posés.
  function cadrerAngle(angle) {
    const dx = angle.dx - (plan.decalage?.dx || 0),
      dy = angle.dy - (plan.decalage?.dy || 0);
    if (!dx && !dy) return;
    decalerOrtho(dx, dy);
  }
  // Les pastilles gardent une taille lisible à l'écran : elles rapetissent
  // dans l'image quand on zoome, au lieu de masquer la toiture.
  const radius = Math.max(plan.width || 0, plan.height || 0) / 55 / Math.pow(f.z, 0.85);
  const coords = (pts) => pts.map((p) => `${p.x},${p.y}`).join(" ");
  // Prix portés par un repère : fourniture, main-d'œuvre et achat. Ils
  // remontent au récapitulatif du plan et au devis.
  function setPrix(m, patch) {
    change(
      "marks",
      plan.marks.map((x) =>
        x.id === m.id ? { ...x, prix: { ...(x.prix || {}), ...patch } } : x,
      ),
    );
  }
  const recap = recapPrix(plan.marks, plan.reference);
  const orthoBox = (
    <div className="ortho-box">
      <Field
        label="Repérer le toit d'une adresse (orthophoto IGN)"
        placeholder="21 rue des Meuniers, Montbrison"
        value={address}
        onChange={(v) => {
          addressManuel.current = true;
          setAddress(v);
        }}
      />
      <Button
        type="button"
        disabled={ortho || loading || !address.trim()}
        onClick={chargerOrtho}
      >
        {ortho
          ? "Chargement de l’orthophoto…"
          : plan.image
            ? "Charger cette orthophoto"
            : "Charger l’orthophoto"}
      </Button>
      <small>
        Fond BD ORTHO 20 cm de l’IGN, gratuit et sans clé, Licence Ouverte
        2.0. L’échelle est connue : trace l’emprise, la surface projetée se
        calcule seule. Vérifie la date de prise de vue avant de t’appuyer
        dessus.
      </small>
    </div>
  );
  return (
    <div className="pro-plan">
      <div className="pair">
        <Field
          required
          label="Bâtiment"
          value={plan.building}
          onChange={(v) => change("building", v)}
        />
        <Field
          required
          label="Vue ou zone"
          value={plan.title}
          onChange={(v) => change("title", v)}
        />
      </div>
      {!plan.image ? (
        <>
        {orthoBox}
        <Files
          label={loading ? "Lecture du plan…" : "Ou importer un plan autorisé"}
          accept="image/jpeg,image/png,image/webp"
          onFiles={async ([file]) => {
            if (loading) return;
            setLoading(true);
            try {
              const image = await planImage(file);
              onChange({ ...plan, ...image });
              setView({ x: 0, y: 0, z: 1 });
              setError("");
            } catch (e) {
              setError(e.message);
            } finally {
              setLoading(false);
            }
          }}
        />
        </>
      ) : (
        <>
          <div className="plan-basemap">
            <b>Fond du plan : carte IGN ou plan importé</b>
            <div className="actions">
              <Button type="button" onClick={retirerFond}>
                Retirer le fond
              </Button>
            </div>
            {plan.centre && (
              <div
                className="plan-angles"
                role="group"
                aria-label="Angle de la vue"
              >
                <small>
                  Angle de la vue : les repères suivent la toiture et restent
                  au dossier même hors cadre.
                </small>
                {ANGLES.map((a) => (
                  <Button
                    key={a.nom}
                    type="button"
                    aria-pressed={
                      (plan.decalage?.dx || 0) === a.dx &&
                      (plan.decalage?.dy || 0) === a.dy
                    }
                    disabled={ortho}
                    onClick={() => cadrerAngle(a)}
                  >
                    {a.nom}
                  </Button>
                ))}
              </div>
            )}
          </div>
          {orthoBox}
          <Field
            required
            label="Source du plan et attribution"
            placeholder="Ex. plan fourni par le gestionnaire, mai 2026"
            value={plan.source}
            onChange={(v) => change("source", v)}
          />
          {!plan.echelleAuto && (
            <>
              <Field
                label="Orientation du nord (° dans le sens horaire depuis le haut)"
                type="number"
                min="0"
                max="359"
                step="1"
                value={plan.orientation ?? ""}
                onChange={(v) => {
                  const texte = String(v).trim().replace(",", "."),
                    n = Number(texte);
                  change(
                    "orientation",
                    texte === "" || !Number.isFinite(n)
                      ? undefined
                      : ((Math.round(n) % 360) + 360) % 360,
                  );
                }}
              />
              <small>
                À indiquer si le nord figure sur le plan importé : la flèche
                suit cet angle dans le PDF. Laisse vide si l’orientation est
                inconnue, la flèche est alors omise plutôt qu’inventée.
              </small>
            </>
          )}
          <Field
            label="Outil de tracé"
            options={[
              ["point", "Repère"],
              ["scale", "Étalonner le plan"],
              ["line", "Longueur"],
              ["area", "Surface projetée"],
              ["ldv", "Ligne de vie (tracé)"],
              ["fenetre", "Fenêtre de toit (repère)"],
              ["sortie", "Sortie de toit : conduit, cheminée, VMC (repère)"],
            ]}
            value={kind}
            onChange={(v) => {
              setKind(v);
              setFiche(
                v === "ldv" ? { ...LIGNE_DEFAUT } : v === "fenetre" ? { ...FENETRE_DEFAUT } : v === "sortie" ? { ...SORTIE_DEFAUT } : null,
              );
              setPoints([]);
              setError("");
            }}
          />
          <p>
            Touche le plan pour placer les points. Au clavier, utilise les
            flèches puis Entrée. Les cotes sont à vérifier sur place.
          </p>
          <div className="plan-zoom" role="group" aria-label="Zoom du plan">
            <Button
              type="button"
              aria-label="Dézoomer le plan"
              disabled={f.z <= 1}
              onClick={() => zoomer(1 / 1.5, 0.5, 0.5)}
            >
              −
            </Button>
            <span aria-live="polite">{Math.round(f.z * 100)} %</span>
            <Button
              type="button"
              aria-label="Zoomer le plan"
              disabled={f.z >= ZOOM_MAX}
              onClick={() => zoomer(1.5, 0.5, 0.5)}
            >
              +
            </Button>
            <Button
              type="button"
              disabled={f.z === 1 && f.x === 0 && f.y === 0}
              onClick={() => setView({ x: 0, y: 0, z: 1 })}
            >
              Ajuster
            </Button>
            {plan.marks.length > 0 && (
              <Button type="button" onClick={cadrerToiture}>
                Cadrer sur les repères
              </Button>
            )}
            {f.z > 1 && (
              <Button type="button" onClick={() => pick(viseur)}>
                Repère ici
              </Button>
            )}
            <small>
              Zoome pour viser au réticule (pince une fois agrandi, ou molette),
              puis glisse pour déplacer. À 100 %, le doigt fait défiler la page.
            </small>
          </div>
          <svg
            ref={planRef}
            className="roof-plan"
            style={{ touchAction: f.z > 1 ? "none" : "pan-y" }}
            viewBox={`${f.x} ${f.y} ${f.width} ${f.height}`}
            role="group"
            aria-label="Plan interactif du bâtiment"
            tabIndex={0}
            onPointerDown={commencerGeste}
            onPointerMove={suivreGeste}
            onPointerUp={finirGeste}
            onPointerCancel={annulerGeste}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                pick(center);
                return;
              }
              const dir = {
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
                ArrowRight: [1, 0],
                ArrowLeft: [-1, 0],
              }[e.key];
              if (dir) {
                e.preventDefault();
                const step = e.shiftKey
                  ? 1
                  : Math.max(1, Math.round(plan.width / f.z / 50));
                const suivant = {
                  x: Math.max(
                    0,
                    Math.min(plan.width, center.x + dir[0] * step),
                  ),
                  y: Math.max(
                    0,
                    Math.min(plan.height, center.y + dir[1] * step),
                  ),
                };
                setCursor(suivant);
                // Si le curseur sort de la vue zoomée, on recentre dessus.
                if (
                  suivant.x < f.x ||
                  suivant.x > f.x + f.width ||
                  suivant.y < f.y ||
                  suivant.y > f.y + f.height
                )
                  setView((v) =>
                    deplacerVue(
                      v,
                      suivant.x - (f.x + f.width / 2),
                      suivant.y - (f.y + f.height / 2),
                      plan.width,
                      plan.height,
                    ),
                  );
              }
            }}
          >
            <image href={plan.image} width={plan.width} height={plan.height} />
            {plan.reference && !plan.echelleAuto && (
              <polyline
                points={coords(plan.reference.points)}
                stroke={markColors.scale}
                strokeDasharray={`${radius} ${radius / 2}`}
                strokeWidth={radius / 3}
              />
            )}
            {plan.marks.map((m) => {
              // La photo liée s'affiche au pied du repère : la pastille photo
              // reste sous le numéro pour ne pas masquer l'ouvrage.
              const photos = (plan.photos || []).filter(
                  (p) => p.markId === m.id,
                ),
                photo = photos[0];
              const cx = m.points[0].x,
                cy = m.points[0].y,
                // Jamais moins de ~28 px à l'écran, même à 100 % sur téléphone :
                // la vue fait f.width pixels image sur ~284 px de large.
                disque = Math.max(radius * 3.2, f.width / 20);
              return (
                <g key={m.id}>
                  {m.kind === "area" ? (
                    <polygon
                      points={coords(m.points)}
                      fill={markColors.area}
                      fillOpacity=".23"
                      stroke={markColors.area}
                      strokeWidth={radius / 3}
                    />
                  ) : (
                    <polyline
                      fill="none"
                      points={coords(m.points)}
                      stroke={COULEURS_EQUIPEMENT[m.equipement?.type] || markColors[m.kind]}
                      strokeWidth={m.equipement?.type === "ligne-de-vie" ? radius / 2 : radius / 3}
                    />
                  )}
                  <DessinEquipement mark={m} plan={plan} radius={radius} />
                  {photo && (
                    <g pointerEvents="none">
                      <defs>
                        <clipPath id={"plan-photo-" + m.id}>
                          <circle cx={cx} cy={cy} r={disque} />
                        </clipPath>
                      </defs>
                      <image
                        href={photo.image}
                        x={cx - disque}
                        y={cy - disque}
                        width={disque * 2}
                        height={disque * 2}
                        preserveAspectRatio="xMidYMid slice"
                        clipPath={"url(#plan-photo-" + m.id + ")"}
                      />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={disque}
                        fill="none"
                        stroke="white"
                        strokeWidth={radius / 3}
                      />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={disque}
                        fill="none"
                        stroke="#282425"
                        strokeOpacity=".5"
                        strokeWidth={radius / 9}
                      />
                    </g>
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={COULEURS_EQUIPEMENT[m.equipement?.type] || markColors[m.kind]}
                    stroke="white"
                    strokeWidth={radius / 8}
                  />
                  <text
                    x={cx}
                    y={cy}
                    dy=".35em"
                    textAnchor="middle"
                    fill="white"
                    fontSize={radius * 1.35}
                  >
                    {m.number}
                  </text>
                  {photos.length > 1 && (
                    <g pointerEvents="none">
                      <circle
                        cx={cx + disque * 0.72}
                        cy={cy - disque * 0.72}
                        r={radius * 0.95}
                        fill="#282425"
                        stroke="white"
                        strokeWidth={radius / 7}
                      />
                      <text
                        x={cx + disque * 0.72}
                        y={cy - disque * 0.72}
                        dy=".35em"
                        textAnchor="middle"
                        fill="white"
                        fontSize={radius * 1.05}
                      >
                        {photos.length}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
            <polyline
              fill="none"
              points={coords(points)}
              stroke="#ffd65b"
              strokeWidth={radius / 3}
            />
            {points.map((p, i) => (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r={radius / 2}
                fill="#ffd65b"
                stroke="#222"
                strokeWidth={radius / 9}
              />
            ))}
            {f.z > 1 && (
              <g
                aria-hidden="true"
                pointerEvents="none"
                stroke="#fff"
                strokeWidth="1.4"
                style={{ filter: "drop-shadow(0 0 1px rgba(0,0,0,.85))" }}
              >
                <line
                  x1={viseur.x - f.width / 10}
                  y1={viseur.y}
                  x2={viseur.x + f.width / 10}
                  y2={viseur.y}
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1={viseur.x}
                  y1={viseur.y - f.width / 10}
                  x2={viseur.x}
                  y2={viseur.y + f.width / 10}
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={viseur.x}
                  cy={viseur.y}
                  r={f.width / 45}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            )}
            <circle
              className="plan-cursor"
              cx={center.x}
              cy={center.y}
              r={radius}
              fill="none"
              stroke="white"
              strokeWidth={radius / 3}
            />
          </svg>
          {plan.source && <small className="plan-credit">{plan.source}</small>}
          {kind === "scale" ? (
            <Field
              label="Distance horizontale connue (m)"
              type="number"
              min="0.01"
              step="any"
              value={length}
              onChange={setLength}
            />
          ) : (
            <Field
              label="Ouvrage repéré"
              placeholder={
                kind === "ldv"
                  ? "Ligne de vie (nom par défaut)"
                  : kind === "fenetre"
                    ? "Ex. fenêtre chambre 1"
                    : kind === "sortie"
                      ? "Ex. poêle du séjour (nom par défaut : la sortie)"
                      : "Ex. caniveau nord, lanterneau, descente EP"
              }
              value={label}
              onChange={setLabel}
            />
          )}
          {kind === "area" && (
            <>
              <Field
                label="Pente du pan (%)"
                type="number"
                min="0"
                max={PENTE_MAX}
                step="1"
                value={pente}
                onChange={setPente}
              />
              <small>
                Relève la pente sur place. Vide ou 0 % pour une toiture plate :
                la surface développée du pan se déduit de cette pente.
              </small>
            </>
          )}
          {kind === "ldv" && fiche && (
            <>
              <small>Trace la ligne d’un ancrage d’extrémité à l’autre, en passant par chaque angle.</small>
              <FicheLigne fiche={fiche} onChange={setFiche} />
            </>
          )}
          {kind === "fenetre" && fiche && <FicheFenetre fiche={fiche} onChange={setFiche} />}
          {kind === "sortie" && fiche && (
            <>
              <small>Pose le repère au pied du conduit, côté amont.</small>
              <FicheSortie fiche={fiche} onChange={setFiche} />
            </>
          )}
          <div className="actions">
            <Button
              type="button"
              disabled={!points.length}
              onClick={() => setPoints(points.slice(0, -1))}
            >
              Annuler le dernier point
            </Button>
            <Button type="button" disabled={!points.length} onClick={add}>
              {kind === "scale" ? "Appliquer l’échelle" : "Ajouter le repère"}
            </Button>
          </div>
          {kind !== "scale" && (
            <label className="case">
              <input
                type="checkbox"
                checked={enchainer}
                onChange={(e) => setEnchainer(e.target.checked)}
              />{" "}
              Enchaîner : garder le nom pour le repère suivant
            </label>
          )}
          {plan.reference && (
            <small>
              {plan.echelleAuto
                ? "Échelle de l’orthophoto · " +
                  String(plan.reference.metres).replace(".", ",") +
                  " m sur la largeur de l’image"
                : "Étalonnage · " +
                  String(plan.reference.metres).replace(".", ",") +
                  " m entre les points de référence"}
            </small>
          )}
          {plan.marks.length > 1 && (
            <Button type="button" onClick={renumeroter}>
              Renuméroter les repères
            </Button>
          )}
          <ol className="plan-legend">
            {plan.marks.map((m) => {
              const prix = prixOuvrage(m, plan.reference);
              return (
              <li key={m.id}>
                <b>
                  {m.number} · {m.label}
                </b>{" "}
                {horsCadre(m, plan.width, plan.height) && (
                  <em className="plan-hors">hors cadre, conservé</em>
                )}{" "}
                {measureKinds[m.kind]} · {measureText(m, plan.reference)}{" "}
                {prix && (
                  <b className="plan-prix-total">{euro(prix.total)} HT</b>
                )}{" "}
                {m.kind === "area" && (
                  <label className="plan-slope">
                    Pente
                    <input
                      type="number"
                      min="0"
                      max={PENTE_MAX}
                      step="1"
                      inputMode="decimal"
                      value={m.pente ?? ""}
                      aria-label={"Pente du pan " + m.label + " en pour cent"}
                      onChange={(e) => {
                        const brut = e.target.value,
                          valeur =
                            brut === ""
                              ? undefined
                              : Math.min(
                                  PENTE_MAX,
                                  Math.max(0, Number(brut)),
                                );
                        change(
                          "marks",
                          plan.marks.map((x) =>
                            x.id === m.id ? { ...x, pente: valeur } : x,
                          ),
                        );
                      }}
                    />
                    %
                  </label>
                )}{" "}
                {m.equipement && (
                  <DetailEquipement
                    mark={m}
                    plan={plan}
                    onChange={(neuf) =>
                      change(
                        "marks",
                        plan.marks.map((x) => (x.id === m.id ? neuf : x)),
                      )
                    }
                  />
                )}
                <details className="plan-prix">
                  <summary>Prix</summary>
                  <div className="plan-prix-grid">
                    <Field
                      label="Fourniture (€/u)"
                      type="number"
                      min="0"
                      step="any"
                      disabled={Boolean(m.prix?.fournitureClient)}
                      value={
                        m.prix?.fournitureClient ? 0 : m.prix?.fournitureHT ?? ""
                      }
                      onChange={(v) => setPrix(m, { fournitureHT: v })}
                    />
                    <Field
                      label="Main-d’œuvre (€/u)"
                      type="number"
                      min="0"
                      step="any"
                      value={m.prix?.mainOeuvreHT ?? ""}
                      onChange={(v) => setPrix(m, { mainOeuvreHT: v })}
                    />
                    <Field
                      label="Achat fourniture (€/u)"
                      type="number"
                      min="0"
                      step="any"
                      disabled={Boolean(m.prix?.fournitureClient)}
                      value={m.prix?.fournitureClient ? 0 : m.prix?.achatHT ?? ""}
                      onChange={(v) => setPrix(m, { achatHT: v })}
                    />
                  </div>
                  <label className="case">
                    <input
                      type="checkbox"
                      checked={Boolean(m.prix?.fournitureClient)}
                      onChange={(e) =>
                        setPrix(m, { fournitureClient: e.target.checked })
                      }
                    />{" "}
                    Fourniture fournie par le client
                  </label>
                  {prix ? (
                    <small className="plan-prix-marge">
                      {prix.quantite} {prix.unite} · fourniture{" "}
                      {euro(prix.fourniture)} · main-d’œuvre{" "}
                      {euro(prix.mainOeuvre)} · marge après achats {euro(prix.marge)}
                    </small>
                  ) : (
                    <small>
                      Renseigne une part fourniture ou main-d’œuvre pour
                      chiffrer l’ouvrage dans le récapitulatif.
                    </small>
                  )}
                </details>{" "}
                <button
                  type="button"
                  aria-label={"Retirer " + m.label}
                  onClick={() =>
                    change(
                      "marks",
                      plan.marks.filter((x) => x.id !== m.id),
                    )
                  }
                >
                  Retirer
                </button>
              </li>
              );
            })}
          </ol>
          {recap.chiffres > 0 && (
            <section className="plan-recap" aria-label="Récapitulatif chiffré">
              <h3>Récapitulatif chiffré du plan</h3>
              <ul>
                {recap.groupes
                  .filter((g) => g.chiffres)
                  .map((g) => (
                    <li key={g.label}>
                      <b>
                        {g.nombre} × {g.label}
                      </b>{" "}
                      <span>{euro(g.total)} HT</span>{" "}
                      <small>
                        fourniture {euro(g.fourniture)} · main-d’œuvre{" "}
                        {euro(g.mainOeuvre)}
                        {g.achat ? " · marge après achats " + euro(g.marge) : ""}
                      </small>
                    </li>
                  ))}
              </ul>
              <p>
                Total : <b>{euro(recap.total.total)} HT</b> · fourniture{" "}
                {euro(recap.total.fourniture)} · main-d’œuvre{" "}
                {euro(recap.total.mainOeuvre)}
                {recap.total.achat
                  ? " · marge après achats " + euro(recap.total.marge)
                  : ""}
              </p>
            </section>
          )}
        </>
      )}
      {plan.image && <PanneauEquipements plan={plan} />}
      <Field
        label="Constats et travaux pour cette vue"
        area
        value={plan.notes}
        onChange={(v) => change("notes", v)}
      />
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
