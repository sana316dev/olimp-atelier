import React, { useEffect, useState } from "react";
import { ClipboardList, Eye, Plus } from "lucide-react";
import { Button, Field, Files, Modal, Section } from "./ui";
import { uid, today, dateFr, line, parseLines, put, quoteBlank } from "./model";
import { deverrouillerVue, validerVue } from "./verrou";
import { feuilleRouteFile } from "./feuille-route";
import { legendePrise, alerteStockage, poidsPhotos } from "./photo-legende";
import {
  measureText,
  repriseQuantite,
  totauxSurfaces,
  reprendreReperes,
} from "./roof-measure";
import { download } from "./vault";
import {
  zipStore,
  unzipStore,
  octetsDataUrl,
  dataUrlImage,
  extensionImage,
  mimeImage,
} from "./zip";
import {
  ANGLES,
  PlanEditor,
  encoderImage,
  planImage,
  vueDecalee,
} from "./plan-editor";
import { avecParts, partsOuvrage, prixOuvrage } from "./prix";
import { proReportFile } from "./pro-report-file";
import { PdfPreview } from "./pdf-preview";
import { TEMPS, cardinal, lireMeteo, mesure } from "./weather";

const fr = (value) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 })
    .format(value)
    .replace(/[\u202f\u00a0]/g, " ");
const enMo = (octets) => (octets / 1048576).toFixed(1).replace(".", ",") + " Mo";

// Ré-encode une photo déjà stockée : même cadrage, moins de pixels.
async function reduirePhoto(photo, max) {
  const img = new Image();
  img.src = photo.image;
  await img.decode();
  if (Math.max(img.naturalWidth, img.naturalHeight) <= max) return photo;
  const ratio = max / Math.max(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return {
    ...photo,
    image: encoderImage(canvas, 0.8),
    width: canvas.width,
    height: canvas.height,
  };
}

// Total des pans d'une vue, avec le bouton qui le chiffre au devis.
function TotalPans({ v, busy, ajouter }) {
  const totaux = totauxSurfaces(v.marks, v.reference);
  if (!totaux) return null;
  const parts = [];
  if (totaux.projetes) parts.push(fr(totaux.projetes) + " m² projetés");
  if (totaux.developpes) parts.push(fr(totaux.developpes) + " m² développés");
  if (totaux.longueur) parts.push(fr(totaux.longueur) + " ml");
  if (totaux.points)
    parts.push(totaux.points + " repère" + (totaux.points > 1 ? "s" : ""));
  return (
    <p className="plan-total">
      Total : <b>{parts.join(" · ")}</b>{" "}
      <Button type="button" disabled={busy} onClick={() => ajouter(totaux)}>
        Chiffrer le total
      </Button>
    </p>
  );
}

const newView = () => ({
  id: uid(),
  building: "",
  title: "",
  source: "",
  notes: "",
  marks: [],
  photos: [],
});
function newVisit(job, client) {
  return {
    id: uid(),
    jobId: job.id,
    date: today(),
    site: job.title,
    address: job.address,
    company: client?.nom || "",
    contact: "",
    contactInfo: [client?.telephone, client?.email].filter(Boolean).join(" · "),
    works: "",
    access: "",
    warning: "",
    weather: null,
    views: [newView()],
  };
}
function EditVisit({ initial, data, save, job, close, versVue }) {
  const [draft, setDraft] = useState(initial),
    [busy, setBusy] = useState(false),
    [photoBusy, setPhotoBusy] = useState(false),
    [stockage, setStockage] = useState(null),
    [devisMsg, setDevisMsg] = useState(""),
    [vueActive, setVueActive] = useState(0),
    [error, setError] = useState("");
  // Ouvert depuis l'accueil de la démo : on descend directement au plan.
  useEffect(() => {
    if (!versVue) return;
    const t = setTimeout(
      () =>
        document
          .querySelector(".pro-view")
          ?.scrollIntoView({ block: "start", behavior: "smooth" }),
      150,
    );
    return () => clearTimeout(t);
  }, []);
  // Le quota du navigateur peut être atteint sans prévenir : on prévient avant.
  useEffect(() => {
    navigator.storage
      ?.estimate?.()
      .then(({ usage, quota }) => setStockage(alerteStockage(usage, quota)))
      .catch(() => {});
  }, []);
  const update = (k, v) => setDraft((prev) => ({ ...prev, [k]: v }));
  const setView = (id, fn) =>
    setDraft((prev) => ({
      ...prev,
      views: prev.views.map((v) => (v.id === id ? fn(v) : v)),
    }));
  // Une photo prise à l'appareil arrive comme un fichier : même réduction et
  // même stockage que celles de la galerie, quel que soit le format du téléphone.
  // Le catalogue fournit la désignation, l'unité et le prix quand il connaît
  // l'ouvrage ; sinon la ligne garde le libellé du repère, prix à saisir.
  function ligneReprise(designation, unite, quantite, origine, ouvrage) {
    const [propose] = parseLines(designation, data.catalog || []);
    const ligne = {
      ...line(propose),
      designation: propose?.designation || designation,
      unite,
      quantite,
      // Catalogue d'abord, puis le dernier prix saisi pour ce libellé : une
      // reprise déjà chiffrée arrive chiffrée la fois suivante.
      prixUnitaireHT:
        propose?.prixUnitaireHT || data.prix?.[designation] || "",
      // L'origine relie la ligne au pan et au repère du plan : le devis peut
      // alors allumer l'ouvrage correspondant au survol.
      ...(origine ? { origine } : {}),
    };
    // Le prix déjà saisi sur le repère l'emporte : fourniture, main-d'œuvre et
    // achat suivent au devis sans ressaisie.
    const parts = ouvrage?.prix ? partsOuvrage(ouvrage.prix) : null;
    if (parts && (parts.fourniture > 0 || parts.mainOeuvre > 0))
      return avecParts(ligne, {
        fournitureHT: parts.fourniture,
        mainOeuvreHT: parts.mainOeuvre,
        achatHT: parts.achat,
        fournitureClient: parts.client,
      });
    return ligne;
  }
  // Mémoire de prix : le tarif retenu pour un libellé est conservé au dossier.
  const memoirePrix = (ligne) =>
    ligne.prixUnitaireHT
      ? {
          ...(data.prix || {}),
          [ligne.designation]: ligne.prixUnitaireHT,
        }
      : data.prix;
  // Pont avec le devis : la reprise d'un ouvrage repéré devient une ligne
  // chiffrable, avec la quantité mesurée sur le plan (surface développée si la
  // pente est renseignée).
  async function ajouterDevis(v, photo) {
    const marque = v.marks.find((m) => m.id === photo.markId);
    if (!marque) return;
    const quantite = repriseQuantite(marque, v.reference);
    if (!quantite)
      return setError(
        "Étalonne le plan ou trace un contour mesurable avant de chiffrer la reprise.",
      );
    setBusy(true);
    setError("");
    try {
      const docs = data.docs || [];
      const brouillon = docs.find(
        (d) => d.kind === "devis" && d.jobId === job.id && d.statut === "brouillon",
      );
      const ligne = ligneReprise(
        marque.label,
        quantite.unite,
        quantite.quantite,
        { reportId: draft.id, vueId: v.id, markId: marque.id },
        marque,
      );
      const doc = brouillon
        ? { ...brouillon, lignes: [...brouillon.lignes, ligne] }
        : { ...quoteBlank(job), lignes: [ligne] };
      await save({ ...data, docs: put(docs, doc), prix: memoirePrix(ligne) });
      setDevisMsg(
        "Reprise « " +
          marque.label +
          " » ajoutée au " +
          (brouillon ? "brouillon " : "devis ") +
          doc.numero +
          " : " +
          String(quantite.quantite).replace(".", ",") +
          " " +
          quantite.unite +
          (ligne.prixUnitaireHT
            ? " à " +
              String(ligne.prixUnitaireHT).replace(".", ",") +
              " €/" +
              ligne.unite +
              "."
            : " (prix à renseigner)."),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  // Le total des pans part au devis comme une seule ligne, quantité par
  // défaut : c'est ce qui sert à commander les matériaux.
  async function ajouterTotalDevis(v, totaux) {
    const quantite = totaux.developpes || totaux.projetes;
    if (!quantite) return;
    setBusy(true);
    setError("");
    try {
      const docs = data.docs || [];
      const brouillon = docs.find(
        (d) => d.kind === "devis" && d.jobId === job.id && d.statut === "brouillon",
      );
      const ligne = ligneReprise(
        "Reprise de couverture — total des pans",
        "m²",
        quantite,
      );
      const doc = brouillon
        ? { ...brouillon, lignes: [...brouillon.lignes, ligne] }
        : { ...quoteBlank(job), lignes: [ligne] };
      await save({ ...data, docs: put(docs, doc), prix: memoirePrix(ligne) });
      setDevisMsg(
        "Total de " +
          fr(quantite) +
          " m² ajouté au " +
          (brouillon ? "brouillon " : "devis ") +
          doc.numero +
          (ligne.prixUnitaireHT
            ? " à " +
              String(ligne.prixUnitaireHT).replace(".", ",") +
              " €/m²."
            : " (prix à renseigner)."),
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  // Trois angles d'un coup : la vue courante reste la vue initiale, et Nord,
  // Est et Sud arrivent en onglets, chacun avec son orthophoto et les repères
  // reportés. Une seule manipulation au lieu de trois cadrages à la main.
  async function creerAngles(v) {
    if (!v.centre)
      return setError(
        "Charge d’abord l’orthophoto du site : les angles se déduisent de son point central.",
      );
    setBusy(true);
    setError("");
    setDevisMsg("Création des vues Nord, Est et Sud…");
    try {
      const faites = [];
      for (const angle of ANGLES.filter((a) => a.dx || a.dy)) {
        const vue = await vueDecalee(v, angle.dx, angle.dy, draft.address);
        faites.push({
          ...vue,
          id: uid(),
          nom: angle.nom,
          title: v.title ? v.title + " · " + angle.nom : angle.nom,
          notes: "",
          photos: [],
        });
      }
      update("views", [...draft.views, ...faites]);
      setVueActive(draft.views.length);
      setDevisMsg(
        "Trois vues créées : " +
          faites.map((f) => f.nom).join(", ") +
          ". Les repères ont suivi la toiture.",
      );
    } catch (e) {
      setError(
        e.message === "Tuile IGN indisponible"
          ? "Orthophoto IGN indisponible : réessaie dans un instant."
          : e.message,
      );
      setDevisMsg("");
    } finally {
      setBusy(false);
    }
  }
  // Ré-encode les photos existantes à 960 px pour rendre du quota.
  async function compacter(v) {
    if (!v.photos?.length) return;
    setBusy(true);
    setPhotoBusy(true);
    try {
      const photos = await Promise.all(
        v.photos.map((p) => reduirePhoto(p, 960)),
      );
      setView(v.id, (view) => ({ ...view, photos }));
      setDevisMsg("Photos compactées à 960 px.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setPhotoBusy(false);
    }
  }
  const nomFichier = (v) =>
    "suivi-" +
    (v.building || "chantier")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  // Export en dossier ZIP : un suivi.json lisible et les images à côté, pas
  // un JSON alourdi de base64. Le même fichier se réimporte.
  async function exporter(v) {
    setBusy(true);
    setError("");
    try {
      const fichiers = [],
        photos = [];
      for (const [i, p] of (v.photos || []).entries()) {
        const nom =
          "photos/" +
          String(i + 1).padStart(2, "0") +
          "-" +
          p.id +
          "." +
          extensionImage(p.image);
        fichiers.push({ nom, octets: octetsDataUrl(p.image) });
        photos.push({ ...p, image: nom });
      }
      const visite = { ...v, photos };
      if (v.image) {
        fichiers.push({ nom: "plan.jpg", octets: octetsDataUrl(v.image) });
        visite.image = "plan.jpg";
      }
      fichiers.unshift({
        nom: "suivi.json",
        octets: new TextEncoder().encode(
          JSON.stringify({ version: 2, visite }, null, 2),
        ),
      });
      download(zipStore(fichiers), nomFichier(v) + ".zip", "application/zip");
      setDevisMsg(
        "Suivi exporté : " +
          photos.length +
          " photo(s), le plan et suivi.json.",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  // Ré-import d'un export : la vue reprend ses repères, son plan et ses photos.
  async function importer(v, file) {
    setBusy(true);
    setPhotoBusy(true);
    setError("");
    try {
      if (file.size > 80 * 1024 * 1024)
        throw Error("Archive trop lourde : 80 Mo au maximum.");
      const entrees = unzipStore(new Uint8Array(await file.arrayBuffer()));
      if (!entrees["suivi.json"])
        throw Error("Archive sans suivi.json : ce n’est pas un export Olimp.");
      const { visite } = JSON.parse(
        new TextDecoder().decode(entrees["suivi.json"]),
      );
      // On ne restaure que ce qu’on sait afficher : un export abîmé ou fabriqué
      // ne doit pas injecter de structure inattendue dans la visite.
      if (!visite || typeof visite !== "object")
        throw Error("suivi.json lisible, mais sans visite à restaurer.");
      if (!Array.isArray(visite.marks) || !Array.isArray(visite.photos || []))
        throw Error("suivi.json ne décrit pas un suivi de chantier.");
      const lire = (nom) =>
        nom && entrees[nom]
          ? dataUrlImage(entrees[nom], mimeImage(nom))
          : "";
      const photos = (visite.photos || [])
        .map((p) => ({ ...p, image: lire(p.image) }))
        .filter((p) => p.image);
      setView(v.id, () => ({
        ...newView(),
        ...visite,
        id: v.id,
        image: lire(visite.image),
        photos,
      }));
      setDevisMsg(
        "Suivi importé : " +
          (visite.marks?.length || 0) +
          " repère(s) et " +
          photos.length +
          " photo(s).",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setPhotoBusy(false);
    }
  }
  function purger(v) {
    if (!v.photos?.length) return;
    if (
      !confirm(
        "Retirer les " +
          v.photos.length +
          " photo(s) de cet appareil ? Les repères restent, mais les photos liées seront perdues. Exporte le suivi avant si tu veux les garder.",
      )
    )
      return;
    setView(v.id, (view) => ({ ...view, photos: [] }));
    setDevisMsg("Photos retirées de cet appareil.");
  }
  async function addPhotos(v, files) {
    setBusy(true);
    setPhotoBusy(true);
    setError("");
    try {
      const faites = files.map(async (file) => ({
        ...(await planImage(file, v.photoEconomique ? 960 : 1280)),
        id: uid(),
        title: legendePrise(),
      }));
      const items = await Promise.all(faites);
      // Dédoublonnage : la même prise importée deux fois n'occupe qu'une fois
      // le quota de l'appareil.
      const deja = new Set((v.photos || []).map((p) => p.image));
      const nouveaux = items.filter((p) => !deja.has(p.image));
      if (nouveaux.length < items.length)
        setDevisMsg(
          items.length - nouveaux.length +
            " photo(s) déjà présente(s) ignorée(s).",
        );
      if (nouveaux.length)
        setView(v.id, (view) => ({
          ...view,
          photos: [...view.photos, ...nouveaux],
        }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setPhotoBusy(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const records = data.proReports || [];
      if (initial.saved && records.find((x) => x.id === initial.id) !== initial)
        throw Error("Ce suivi a changé. Rouvre sa dernière version.");
      await save({
        ...data,
        proReports: put(records, { ...draft, saved: true }),
      });
      close();
    } catch (ex) {
      setError(ex.message);
    } finally {
      setBusy(false);
    }
  }
  const octetsPhotos = poidsPhotos(
    draft.views.flatMap((v) => v.photos || []),
  );
  // Une seule vue à l'écran : les onglets remplacent la pile de formulaires.
  const actif = Math.min(vueActive, Math.max(0, draft.views.length - 1));
  return (
    <Modal
      title="Suivi de chantier professionnel"
      close={close}
      wide
      dirty={draft !== initial}
    >
      <form className="form-body" onSubmit={submit}>
        {stockage?.alerte && (
          <p role="alert" className="notice">
            Stockage de l’appareil à {stockage.pourcentage} %
            {octetsPhotos
              ? " (photos du suivi : " + enMo(octetsPhotos) + ")"
              : ""}
            {" : "}allège les photos ou exporte une sauvegarde avant d’en
            ajouter.
          </p>
        )}
        <ol className="pro-parcours" aria-label="Parcours de la visite">
          <li>
            <b>1</b> Site et adresse
          </li>
          <li>
            <b>2</b> Charger la carte IGN
          </li>
          <li>
            <b>3</b> Repères et photos
          </li>
          <li>
            <b>4</b> Aperçu du rapport
          </li>
        </ol>
        <div className="pair">
          <Field
            required
            label="Date de visite"
            type="date"
            value={draft.date}
            onChange={(v) => update("date", v)}
          />
          <Field
            required
            label="Site concerné"
            value={draft.site}
            onChange={(v) => update("site", v)}
          />
        </div>
        <Field
          label="Adresse du site"
          required
          value={draft.address}
          onChange={(v) => update("address", v)}
        />
        <Field
          label="Donneur d’ordre"
          required
          value={draft.company}
          onChange={(v) => update("company", v)}
        />
        <div className="pair">
          <Field
            label="À l’attention de"
            value={draft.contact}
            onChange={(v) => update("contact", v)}
          />
          <Field
            label="Coordonnées du destinataire"
            value={draft.contactInfo}
            onChange={(v) => update("contactInfo", v)}
          />
        </div>
        <Field
          label="Nature des travaux"
          required
          area
          value={draft.works}
          onChange={(v) => update("works", v)}
        />
        <Field
          label="Accès et contraintes"
          area
          value={draft.access}
          onChange={(v) => update("access", v)}
        />
        <section className="weather-capture">
          <h3>Météo de la visite</h3>
          {draft.weather ? (
            <>
              <p>
                {TEMPS[draft.weather.mesures.code] || "Conditions relevées"} ·{" "}
                {mesure(draft.weather.mesures.temp, "°C", 1)} · vent{" "}
                {mesure(draft.weather.mesures.vent, "km/h")} (rafales{" "}
                {mesure(draft.weather.mesures.rafales, "km/h")}) ·{" "}
                {cardinal(draft.weather.mesures.direction)} · pluie{" "}
                {mesure(draft.weather.mesures.pluie, "mm/h", 1)} · humidité{" "}
                {mesure(draft.weather.mesures.humidite, "%")}
              </p>
              <small>
                Relevé à{" "}
                {new Date(draft.weather.at).toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                · {draft.weather.lieu}
              </small>
              <Button type="button" onClick={() => update("weather", null)}>
                Retirer le relevé
              </Button>
            </>
          ) : (
            <>
              <p>
                Note les conditions du moment : elles partent dans le rapport de
                visite et expliquent un séchage lent ou un arrêt de chantier.
              </p>
              <Button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    update(
                      "weather",
                      await lireMeteo({ adresse: draft.address || draft.site }),
                    );
                  } catch {
                    setError("Météo indisponible : vérifie la connexion.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Relever la météo du site
              </Button>
            </>
          )}
        </section>
        <div className="pro-tabs" role="tablist" aria-label="Vues du suivi">
          {draft.views.map((v, i) => (
            <button
              key={v.id}
              type="button"
              role="tab"
              aria-selected={actif === i}
              className={"tab" + (actif === i ? " actif" : "")}
              onClick={() => setVueActive(i)}
            >
              {v.nom || "Vue " + (i + 1)}
            </button>
          ))}
        </div>
        {draft.views.map((v, i) =>
          i !== actif ? null : v.validee ? (
          <fieldset className="pro-view vue-figee" key={v.id}>
            <legend>{v.nom || "Vue " + (i + 1)}</legend>
            <p className="vue-figee-etat">
              <b>Vue validée le {dateFr(v.validee.le.slice(0, 10))}</b>
              {v.versions?.length > 1 && " · version " + v.versions.length}
            </p>
            {v.image && (
              <img
                className="vue-figee-plan"
                src={v.image}
                alt={"Plan de la " + (v.nom || "vue " + (i + 1))}
              />
            )}
            {v.marks.length > 0 && (
              <ul className="vue-figee-liste">
                {v.marks.map((m) => {
                  const prix = prixOuvrage(m, v.reference);
                  return (
                    <li key={m.id}>
                      <b>{m.number}</b> {m.label} ·{" "}
                      {measureText(m, v.reference)}
                      {prix ? " · " + fr(prix.total) + " € HT" : ""}
                    </li>
                  );
                })}
              </ul>
            )}
            {/* La vue validée se relit comme le client la recevra : les photos
                liées s’affichent avec leur légende et le repère qu’elles
                documentent, pas seulement leur nombre. */}
            {(v.photos || []).length > 0 && (
              <div className="vue-figee-photos">
                {(v.photos || []).map((p) => {
                  const lie = v.marks.find((m) => m.id === p.markId);
                  return (
                    <figure key={p.id}>
                      <img
                        src={p.image}
                        alt={p.title || "Photo de chantier"}
                        loading="lazy"
                      />
                      <figcaption>
                        {p.title || "Photo de chantier"}
                        {lie && (
                          <span className="vue-figee-lien">
                            Repère {lie.number} · {lie.label}
                          </span>
                        )}
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            )}
            {v.notes && <p className="vue-figee-notes">{v.notes}</p>}
            <small>
              Repères, mesures, prix et notes sont figés ; les photos restent
              liées à la vue. C’est la dernière version validée qui part au
              client.
            </small>
            <div className="actions">
              <Button
                type="button"
                onClick={() => setView(v.id, (vue) => deverrouillerVue(vue))}
              >
                Corriger : nouvelle version
              </Button>
            </div>
          </fieldset>
        ) : (
          <fieldset className="pro-view" key={v.id}>
            <legend>{v.nom || "Vue " + (i + 1)}</legend>
            <div className="vue-validation">
              <Button
                type="button"
                onClick={() => setView(v.id, (vue) => validerVue(vue))}
              >
                Valider et verrouiller la vue
              </Button>
              <small>
                Fige repères, mesures, prix et notes ; les photos restent liées.
                Une correction créera une version datée.
              </small>
            </div>
            <Field
              label="Nom de la vue"
              placeholder={"Vue " + (i + 1)}
              value={v.nom || ""}
              onChange={(nom) =>
                setView(v.id, (view) => ({ ...view, nom }))
              }
            />
            <PlanEditor
              plan={v}
              adresse={draft.address}
              onChange={(plan) => setView(v.id, () => plan)}
            />
            <TotalPans
              v={v}
              busy={busy}
              ajouter={(totaux) => ajouterTotalDevis(v, totaux)}
            />
            {i > 0 && draft.views[i - 1]?.marks?.length > 0 && (
              <Button
                type="button"
                onClick={() =>
                  setView(v.id, (view) => ({
                    ...view,
                    marks: reprendreReperes(draft.views[i - 1], view),
                  }))
                }
              >
                Reprendre les repères de la vue {i}
              </Button>
            )}
            {v.centre && (
              <>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => creerAngles(v)}
                >
                  Créer Nord, Est et Sud d’un coup
                </Button>
                <small>
                  Trois vues s’ajoutent en onglets, cadrées à 40 m autour du
                  site, avec les repères déjà posés.
                </small>
              </>
            )}
            {v.photos.map((p) => (
              <div key={p.id} className="pro-photo">
                <img src={p.image} alt={p.title || "Photo de chantier"} />
                <Field
                  label="Légende de la photo"
                  value={p.title}
                  onChange={(value) =>
                    setView(v.id, (view) => ({
                      ...view,
                      photos: view.photos.map((item) =>
                        item.id === p.id ? { ...item, title: value } : item,
                      ),
                    }))
                  }
                />
                <Field
                  label="Ouvrage lié à la photo"
                  options={[
                    ["", "Vue entière"],
                    ...v.marks.map((m) => [m.id, m.number + " · " + m.label]),
                  ]}
                  value={v.marks.some((m) => m.id === p.markId) ? p.markId : ""}
                  onChange={(value) =>
                    setView(v.id, (view) => ({
                      ...view,
                      photos: view.photos.map((item) =>
                        item.id === p.id
                          ? { ...item, markId: value || undefined }
                          : item,
                      ),
                    }))
                  }
                />
                {p.markId && (
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => ajouterDevis(v, p)}
                  >
                    Ajouter la reprise au devis
                  </Button>
                )}
                <Button
                  type="button"
                  onClick={() =>
                    setView(v.id, (view) => ({
                      ...view,
                      photos: view.photos.filter((item) => item.id !== p.id),
                    }))
                  }
                >
                  Retirer la photo
                </Button>
              </div>
            ))}
            <Files
              label={photoBusy ? "Réduction de la photo…" : "Prendre une photo"}
              accept="image/*"
              capture="environment"
              disabled={photoBusy}
              onFiles={(files) => addPhotos(v, files)}
            />
            <Files
              label="Joindre une photo à cette vue"
              accept="image/jpeg,image/png,image/webp"
              onFiles={(files) => addPhotos(v, files)}
            />
            <small>
              {v.photos.length} photo(s) · {enMo(poidsPhotos(v.photos))} pour
              cette vue
            </small>
            <label className="case">
              <input
                type="checkbox"
                checked={Boolean(v.photoEconomique)}
                onChange={(e) =>
                  setView(v.id, (view) => ({
                    ...view,
                    photoEconomique: e.target.checked,
                  }))
                }
              />{" "}
              Photos économiques (960 px, plus légères à stocker)
            </label>
            <div className="actions">
              <Button
                type="button"
                disabled={busy || !v.photos.length}
                onClick={() => compacter(v)}
              >
                Compacter les photos
              </Button>
              <Button type="button" onClick={() => exporter(v)}>
                Exporter le suivi
              </Button>
              <Button
                type="button"
                disabled={!v.photos.length}
                onClick={() => purger(v)}
              >
                Retirer les photos de l’appareil
              </Button>
            </div>
            <Files
              label="Restaurer un export (.zip)"
              accept=".zip,application/zip"
              disabled={busy}
              onFiles={(files) => files[0] && importer(v, files[0])}
            />
            {devisMsg && (
              <p role="status" className="notice">
                {devisMsg}
              </p>
            )}
            {draft.views.length > 1 && (
              <Button
                type="button"
                onClick={() => {
                  if (
                    confirm("Retirer cette vue et ses repères du brouillon ?")
                  )
                    update(
                      "views",
                      draft.views.filter((x) => x.id !== v.id),
                    );
                }}
              >
                Retirer cette vue
              </Button>
            )}
          </fieldset>
        ))}
        <Button
          type="button"
          icon={Plus}
          onClick={() => update("views", [...draft.views, newView()])}
        >
          Ajouter une vue ou un bâtiment
        </Button>
        <Field
          area
          label="Points d’attention du dossier"
          value={draft.warning}
          onChange={(v) => update("warning", v)}
        />
        {error && <p role="alert">{error}</p>}
        <Button type="submit" variant="primary" disabled={busy}>
          Enregistrer le suivi
        </Button>
      </form>
    </Modal>
  );
}
export function ProReports({ job, data, save, example, ouvrir, ouvert }) {
  const [edit, setEdit] = useState(null),
    [versVue, setVersVue] = useState(false),
    [preview, setPreview] = useState(null);
  const reports = (data.proReports || [])
    .filter((r) => r.jobId === job.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  // Ouverture demandée depuis l'accueil de la démo : le suivi s'ouvre
  // directement dans l'éditeur.
  useEffect(() => {
    if (!ouvrir) return;
    const r = reports.find((x) => x.id === ouvrir.reportId);
    if (r) {
      setVersVue(true);
      setEdit(r);
    }
    ouvert?.();
  }, [ouvrir]);
  return (
    <Section
      title="Suivi des bâtiments"
      action={
        <Button
          icon={Plus}
          onClick={() =>
            setEdit(
              newVisit(
                job,
                data.clients.find((c) => c.id === job.clientId),
              ),
            )
          }
        >
          Nouveau suivi
        </Button>
      }
    >
      <p>
        <a
          className="btn"
          href={
            "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(job.address)
          }
          target="_blank"
          rel="noopener noreferrer"
        >
          Repérer le site sur Google Maps
        </a>
      </p>
      {!reports.length && (
        <p>
          Réunissez le destinataire, les vues annotées et les interventions par
          bâtiment dans un rapport de visite.
        </p>
      )}
      {reports.map((r) => (
        <div className="pro-entry" key={r.id}>
          <div>
            <b>{r.site}</b>
            <small>
              {dateFr(r.date)} · {r.views.length} vue
              {r.views.length > 1 ? "s" : ""}
              {r.weather
                ? " · " +
                  mesure(r.weather.mesures.temp, "°C", 1) +
                  " · vent " +
                  mesure(r.weather.mesures.vent, "km/h")
                : ""}
            </small>
          </div>
          <div className="actions">
            <Button
              icon={ClipboardList}
              onClick={() => {
                setVersVue(false);
                setEdit(r);
              }}
            >
              Modifier
            </Button>
            <Button
              icon={Eye}
              onClick={() =>
                setPreview({
                  name: "Suivi de chantier · " + r.site,
                  make: () => proReportFile(r, example),
                })
              }
            >
              Aperçu du suivi
            </Button>
            <Button
              icon={ClipboardList}
              onClick={() =>
                setPreview({
                  name: "Feuille de route · " + r.site,
                  make: () => feuilleRouteFile(r, example),
                })
              }
            >
              Feuille de route
            </Button>
          </div>
        </div>
      ))}
      {edit && (
        <EditVisit
          initial={edit}
          data={data}
          save={save}
          job={job}
          versVue={versVue}
          close={() => {
            setEdit(null);
            setVersVue(false);
          }}
        />
      )}
      {preview && <PdfPreview {...preview} close={() => setPreview(null)} />}
    </Section>
  );
}

/** Les rapports pro d'un chantier, rangés aussi avec ses autres rapports. */
export function RapportsPro({ job, data, example, modifier }) {
  const [preview, setPreview] = useState(null);
  const reports = (data.proReports || [])
    .filter((r) => r.jobId === job.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (!reports.length) return null;
  return (
    <>
      {reports.map((r) => (
        <div className="pro-entry" key={r.id}>
          <div>
            <b>Rapport de suivi · {r.site}</b>
            <small>
              {dateFr(r.date)} · {r.views.length} vue
              {r.views.length > 1 ? "s" : ""} · plans annotés, photos et
              ouvrages
            </small>
          </div>
          <div className="actions">
            <Button
              icon={Eye}
              onClick={() =>
                setPreview({
                  name: "Suivi de chantier · " + r.site,
                  make: () => proReportFile(r, example),
                })
              }
            >
              Aperçu du rapport
            </Button>
            <Button icon={ClipboardList} onClick={() => modifier(r.id)}>
              Modifier
            </Button>
          </div>
        </div>
      ))}
      {preview && <PdfPreview {...preview} close={() => setPreview(null)} />}
    </>
  );
}
