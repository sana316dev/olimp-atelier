import React, { useEffect, useState } from "react";
import { ClipboardList, Eye, Plus } from "lucide-react";
import { Button, Field, Files, Modal, Section } from "./ui";
import { uid, today, dateFr, line, put, quoteBlank } from "./model";
import { legendePrise, alerteStockage } from "./photo-legende";
import { repriseQuantite } from "./roof-measure";
import { PlanEditor, planImage } from "./plan-editor";
import { proReportFile } from "./pro-report-file";
import { PdfPreview } from "./pdf-preview";
import { TEMPS, cardinal, lireMeteo, mesure } from "./weather";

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
function EditVisit({ initial, data, save, job, close }) {
  const [draft, setDraft] = useState(initial),
    [busy, setBusy] = useState(false),
    [photoBusy, setPhotoBusy] = useState(false),
    [stockage, setStockage] = useState(null),
    [devisMsg, setDevisMsg] = useState(""),
    [error, setError] = useState("");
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
      const ligne = {
        ...line({ designation: marque.label, unite: quantite.unite }),
        quantite: quantite.quantite,
      };
      const doc = brouillon
        ? { ...brouillon, lignes: [...brouillon.lignes, ligne] }
        : { ...quoteBlank(job), lignes: [ligne] };
      await save({ ...data, docs: put(docs, doc) });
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
          ".",
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function addPhotos(v, files) {
    setBusy(true);
    setPhotoBusy(true);
    setError("");
    try {
      const items = await Promise.all(
        files.map(async (file) => ({
          ...(await planImage(file, 1280)),
          id: uid(),
          title: legendePrise(),
        })),
      );
      setView(v.id, (view) => ({ ...view, photos: [...view.photos, ...items] }));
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
            Stockage de l’appareil à {stockage.pourcentage} % : allège les
            photos ou exporte une sauvegarde avant d’en ajouter.
          </p>
        )}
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
        {draft.views.map((v, i) => (
          <fieldset className="pro-view" key={v.id}>
            <legend>Vue {i + 1}</legend>
            <PlanEditor
              plan={v}
              adresse={draft.address}
              onChange={(plan) => setView(v.id, () => plan)}
            />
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
          label="Observations particulières du dossier"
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
export function ProReports({ job, data, save, example }) {
  const [edit, setEdit] = useState(null),
    [preview, setPreview] = useState(null);
  const reports = (data.proReports || [])
    .filter((r) => r.jobId === job.id)
    .sort((a, b) => b.date.localeCompare(a.date));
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
            <Button icon={ClipboardList} onClick={() => setEdit(r)}>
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
          </div>
        </div>
      ))}
      {edit && (
        <EditVisit
          initial={edit}
          data={data}
          save={save}
          job={job}
          close={() => setEdit(null)}
        />
      )}
      {preview && <PdfPreview {...preview} close={() => setPreview(null)} />}
    </Section>
  );
}
