import React, { useState } from "react";
import { Button, Field, Modal, Voice } from "./ui";
import { clientBlank, parseClient, kinds, put } from "./model";
import { resumeClient } from "./dictee";
export function DetailsEditor({
  type,
  initial,
  data,
  save,
  close,
  opened,
  dictate = false,
}) {
  const [x, S] = useState(() => structuredClone(initial)),
    [c, C] = useState(clientBlank),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  const isJob = type === "job",
    person = type === "client",
    newClient = isJob && !x.clientId;
  const current = person ? x : c;
  const val = (k, v) => S((o) => ({ ...o, [k]: v }));
  const setPerson = (k, v) => (person ? S : C)((o) => ({ ...o, [k]: v }));
  const applyPerson = (v) =>
    (person ? S : C)((o) => ({ ...o, ...parseClient(v) }));
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    B(true);
    try {
      let next = data;
      if (person || newClient)
        next = { ...next, clients: put(next.clients, current) };
      if (isJob) {
        let job = { ...x, clientId: x.clientId || c.id };
        next = { ...next, jobs: put(next.jobs, job) };
      }
      if (type === "item") next = { ...next, catalog: put(next.catalog, x) };
      await save(next);
      close();
      if (isJob) opened(x.id);
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <Modal
      dirty={
        JSON.stringify(x) !== JSON.stringify(initial) || (newClient && !!c.nom)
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
              label="Type de dossier"
              value={x.segment || "particulier"}
              options={[
                ["particulier", "Particulier"],
                ["pro", "Site professionnel"],
              ]}
              disabled={data.proReports?.some((r) => r.jobId === x.id)}
              onChange={(v) => val("segment", v)}
            />
            <Field
              label="Nom du chantier"
              required
              value={x.title}
              onChange={(v) => val("title", v)}
              placeholder="Réfection de noue · versant cour"
            />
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
            {[
              ["nom", "Nom du client"],
              ["telephone", "Téléphone"],
              ["email", "E-mail"],
              ["adresse", "Adresse de facturation"],
              ["codePostal", "Code postal"],
              ["ville", "Ville"],
              ["siret", "SIRET du client professionnel"],
            ].map(([k, label]) => (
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
          </>
        )}
        {isJob && (
          <>
            <Field
              label="Adresse du chantier"
              required
              value={x.address}
              onChange={(v) => val("address", v)}
            />
            <div className="pair">
              <Field
                label="Intervention"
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
