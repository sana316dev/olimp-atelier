import React, { useState } from "react";
import { Button, Field, Modal, Voice } from "./ui";
import { clientBlank, parseClient, kinds, put, today } from "./model";
import { VueAerienne } from "./vue-aerienne";
import { resumeClient } from "./dictee";
export function DetailsEditor({
  type,
  initial,
  data,
  save,
  close,
  opened,
  creerChantier,
  dictate = false,
}) {
  const [x, S] = useState(() => structuredClone(initial)),
    [c, C] = useState(clientBlank),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    // Vue aérienne proposée dès que l'adresse du chantier est saisie ; ses
    // captures partent dans les photos du chantier à l'enregistrement.
    [vueOuverte, setVueOuverte] = useState(false),
    [captures, setCaptures] = useState([]),
    // Dans la fiche chantier, le nouveau client tient en deux champs ; le
    // reste s'ouvre si on en a besoin.
    [plusInfos, setPlusInfos] = useState(false);
  const isJob = type === "job",
    person = type === "client",
    newClient = isJob && !x.clientId;
  const current = person ? x : c;
  const nouveauChantier = isJob && !data.jobs.some((j) => j.id === x.id);
  const clientDuChantier = newClient ? c : data.clients.find((p) => p.id === x.clientId);
  const segment = x.segment || (nouveauChantier ? clientDuChantier?.categorie || "pro" : "particulier");
  const val = (k, v) => S((o) => ({ ...o, [k]: v }));
  const setPerson = (k, v) => (person ? S : C)((o) => ({ ...o, [k]: v }));
  const applyPerson = (v) =>
    (person ? S : C)((o) => ({ ...o, ...parseClient(v) }));
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const continuerAvecChantier = person && event.nativeEvent.submitter?.value === "creer-chantier";
    B(true);
    try {
      let next = data;
      if (person || newClient)
        next = { ...next, clients: put(next.clients, current) };
      if (isJob) {
        const job = { ...x, segment, clientId: x.clientId || c.id };
        next = { ...next, jobs: put(next.jobs, job) };
        if (captures.length)
          next = {
            ...next,
            photos: [
              ...captures.map((ph) => ({ ...ph, jobId: x.id })),
              ...(next.photos || []),
            ],
          };
      }
      if (type === "item") next = { ...next, catalog: put(next.catalog, x) };
      await save(next);
      close();
      if (isJob) opened(x.id);
      if (continuerAvecChantier) creerChantier(current);
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <Modal
      dirty={
        JSON.stringify(x) !== JSON.stringify(initial) ||
        (newClient && !!c.nom) ||
        captures.length > 0
      }
      title={
        isJob
          ? "Fiche chantier"
          : person
            ? "Fiche client"
            : "Prestation ou matériau"
      }
      close={close}
    >
      <form className="form-body" onSubmit={submit}>
        {isJob && (
          <>
            <Field
              label="Nom du chantier"
              required
              value={x.title}
              onChange={(v) => val("title", v)}
              placeholder="Réfection de noue · versant cour"
            />
            <Field
              label="Adresse du chantier"
              required
              value={x.address}
              onChange={(v) => val("address", v)}
            />
            {(x.address || "").trim().length >= 8 && (
              <div className="proposition-ign">
                <div>
                  <b>Voir le toit vu du ciel</b>
                  <small>
                    {captures.length
                      ? captures.length + (captures.length > 1 ? " captures prêtes" : " capture prête") + " pour les photos du chantier"
                      : "Vue aérienne IGN de cette adresse, à cadrer et à capturer"}
                  </small>
                </div>
                <Button variant="subtle" onClick={() => setVueOuverte(true)}>
                  Ouvrir la vue
                </Button>
              </div>
            )}
            {captures.length > 0 && (
              <div className="job-gallery" aria-label="Captures à enregistrer">
                {captures.map((photo, i) => (
                  <div key={photo.id}>
                    <img src={photo.data} alt={photo.nom} />
                    <Button aria-label={"Retirer la capture " + (i + 1)}
                      onClick={() => setCaptures((liste) => liste.filter((p) => p.id !== photo.id))}>
                      Retirer
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {vueOuverte && (
              <VueAerienne
                adresse={x.address}
                close={() => setVueOuverte(false)}
                onCapture={({ data, nom }) =>
                  setCaptures((l) => [
                    ...l,
                    { id: crypto.randomUUID(), nom, data, type: "detail", zone: "Vue aérienne", date: today() },
                  ])
                }
              />
            )}
            <Field
              label="Client du chantier"
              disabled={
                data.docs.some((d) => d.jobId === x.id) ||
                data.reports.some((r) => r.jobId === x.id) ||
                data.proReports?.some((r) => r.jobId === x.id)
              }
              value={x.clientId}
              options={[
                ["", "Créer un client"],
                ...data.clients.map((p) => [p.id, p.nom]),
              ]}
              onChange={(v) => val("clientId", v)}
            />
          </>
        )}
        {(person || newClient) && (
          <>
            <Voice
              initialOpen={dictate}
              role="Chaque information reconnue rejoint son champ : nom, téléphone, adresse, code postal, ville, SIRET."
              example="Nom Camille Rivière, adresse 12 rue du Parc, code postal 42600, ville Montbrison"
              apercu={(v) => resumeClient(parseClient(v))}
              onApply={applyPerson}
            />
            <div className="choix-client" role="radiogroup" aria-label="Type de client">
              {[
                ["pro", "Professionnel", "Entreprise, syndic, commerce"],
                ["particulier", "Particulier", "Maison, appartement"],
              ].map(([k, titre, sous]) => {
                const actif = (current.categorie || "pro") === k;
                return (
                  <button
                    type="button"
                    key={k}
                    role="radio"
                    aria-checked={actif}
                    className={"choix-client-option" + (actif ? " actif" : "")}
                    onClick={() => setPerson("categorie", k)}
                  >
                    <b>{titre}</b>
                    <small>{sous}</small>
                  </button>
                );
              })}
            </div>
            {[
              ["nom", (current.categorie || "pro") === "pro" ? "Nom de l'entreprise" : "Nom du client"],
              ["telephone", "Téléphone"],
              ["email", "E-mail"],
              ["adresse", "Adresse de facturation"],
              ["codePostal", "Code postal"],
              ["ville", "Ville"],
              ["siret", "SIRET (facultatif, à compléter plus tard)"],
            ]
              .filter(([k]) => k !== "siret" || (current.categorie || "pro") === "pro")
              .filter(([k]) => person || plusInfos || k === "nom" || k === "telephone")
              .map(([k, label]) => (
              <Field
                key={k}
                label={label}
                required={k === "nom"}
                type={
                  k === "email" ? "email" : k === "telephone" ? "tel" : "text"
                }
                value={current[k]}
                onChange={(v) => setPerson(k, v)}
              />
            ))}
            {!person && !plusInfos && (
              <button type="button" className="plus-infos" onClick={() => setPlusInfos(true)}>
                + E-mail, adresse de facturation{(current.categorie || "pro") === "pro" ? ", SIRET" : ""} (facultatif)
              </button>
            )}
          </>
        )}
        {isJob && (
          <>
            <Field
              label="Type de dossier"
              value={segment}
              options={[
                ["particulier", "Particulier"],
                ["pro", "Site professionnel"],
              ]}
              disabled={data.proReports?.some((r) => r.jobId === x.id)}
              onChange={(v) => val("segment", v)}
            />
            <div className="pair">
              <Field
                label="Intervention"
                libre
                options={kinds}
                value={x.kind}
                onChange={(v) => val("kind", v)}
              />
              <Field
                label="Étape du chantier"
                options={[
                  "À visiter",
                  "À chiffrer",
                  "Planifié",
                  "En travaux",
                  "Terminé",
                ]}
                value={x.status}
                onChange={(v) => val("status", v)}
              />
            </div>
            <Field
              label="Date de visite"
              type="date"
              required
              value={x.date}
              onChange={(v) => val("date", v)}
            />
          </>
        )}
        {(isJob || person) && (
          <Field
            label="Notes"
            area
            value={x.notes}
            onChange={(v) => val("notes", v)}
          />
        )}
        {type === "item" && (
          <>
            <Field
              label="Désignation"
              required
              value={x.designation}
              onChange={(v) => val("designation", v)}
            />
            <div className="pair">
              <Field
                label="Famille"
                required
                value={x.group}
                onChange={(v) => val("group", v)}
              />
              <Field
                label="Unité"
                required
                value={x.unite}
                onChange={(v) => val("unite", v)}
              />
            </div>
            <Field
              label="Nature"
              value={x.type}
              options={[
                ["main_oeuvre", "Main-d’œuvre"],
                ["materiel", "Fourniture"],
                ["frais", "Frais"],
              ]}
              onChange={(v) => val("type", v)}
            />
            <Field
              label="Prix habituel HT (€)"
              type="number"
              min="0"
              step=".01"
              value={x.prixUnitaireHT}
              onChange={(v) => val("prixUnitaireHT", v)}
            />
            <Field
              label="Mots reconnus en dictée"
              value={x.keywords}
              onChange={(v) => val("keywords", v)}
            />
          </>
        )}
        <div className="actions foot">
          <Button type="submit" variant="primary" disabled={busy}>
            Enregistrer{" "}
            {isJob ? "le chantier" : person ? "le client" : "la prestation"}
          </Button>
          {person && current.adresse?.trim() && (
            <Button type="submit" name="suite" value="creer-chantier" disabled={busy}>
              Créer un chantier à cette adresse
            </Button>
          )}
        </div>
        {msg && (
          <p role="alert" className="notice">
            {msg}
          </p>
        )}
      </form>
    </Modal>
  );
}
