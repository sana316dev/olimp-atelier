import React, { useState } from "react";
import { equipementsVue } from "./equipements";
import {
  Plus,
  Download,
  Eye,
  Landmark,
  Bell,
  Copy,
  Receipt,
  FileText,
  Check,
} from "lucide-react";
import { Field, Button, Voice, Modal } from "./ui";
import { resumeLignes } from "./dictee";
import {
  uid,
  line,
  parseLines,
  euro,
  taxValues,
  quoteBlank,
  totauxDocument,
  today,
  put,
} from "./model";
import {
  commercialFile,
  commercialSnapshot,
  bankDetails,
  bankError,
} from "./document-files";
import { PdfPreview } from "./pdf-preview";
import { OnSiteSignature } from "./signature";
import { QuoteLines } from "./quote-lines";
import { PlanApercu } from "./plan-apercu";
import { reminderTasks } from "./followup";
import { MessageEditor } from "./followup-ui";

import {
  creerModeleDepuisContenu,
  appliquerModele,
  dupliquerDevis,
} from "./voltis/modeles";
import { LABELS_MODE_PAIEMENT } from "./voltis/types";
import { docName, invoiceFrom, creditFrom } from "./billing";
import { download } from "./vault";
export const statuses = {
  brouillon: "Brouillon",
  envoye: "Envoyé",
  accepte: "Accepté",
  refuse: "Refusé",
  envoyee: "Émise",
  payee: "Réglée",
};
export const total = (d) =>
  totauxDocument(
    d.lignes,
    d.tax !== "exonere" && d.tax !== "",
    Number(d.tax) || 0,
  );
export function Documents({
  job,
  data,
  initial,
  close,
  save,
  issue,
  example,
  openDoc,
  dictate = false,
}) {
  const [d, S] = useState(() => structuredClone(initial)),
    [msg, M] = useState(""),
    [item, I] = useState(""),
    [template, T] = useState(""),
    [modelName, N] = useState(""),
    [pay, P] = useState(""),
    [busy, B] = useState(false),
    [deposit, A] = useState("");
  const bill = d.kind === "facture",
    draft = d.statut === "brouillon",
    client = data.clients.find((c) => c.id === job.clientId);
  const [signing, setSigning] = useState(null);
  const [preview, setPreview] = useState(null),
    [task, setTask] = useState(null);
  const bank = bankDetails(d, data.settings);
  const reminder = reminderTasks(data).find((t) => t.source.id === d.id);
  const totals = total(d),
    received =
      Number(d.acompteVerse || 0) +
      (d.payments || []).reduce((s, v) => s + v.amount, 0);
  const credit = d.subtype === "avoir",
    restricted = credit || d.subtype === "solde" || d.subtype === "acompte";
  const credited = data.docs.find(
    (x) => x.creditOf === d.id && x.statut !== "brouillon",
  );
  const frozen = !draft || !!restricted;
  const related = data.docs.filter(
    (x) => x.devisId === d.id && x.subtype !== "avoir",
  );
  const advance = related.find((x) => x.subtype === "acompte");
  const set = (k, v) => S({ ...d, [k]: v });
  const [survol, setSurvol] = useState("");
  const change = (id, key, val) =>
    set(
      "lignes",
      d.lignes.map((l) => (l.id === id ? { ...l, [key]: val } : l)),
    );
  // Une ligne peut changer plusieurs champs à la fois : la répartition
  // fourniture / main-d'œuvre réécrit le prix unitaire et l'achat ensemble.
  const patchLine = (id, next) =>
    set(
      "lignes",
      d.lignes.map((l) => (l.id === id ? next : l)),
    );
  const add = (ls) => set("lignes", [...d.lignes, ...ls]);
  // Lignes de vie et fenêtres de toit repérées sur les vues des dossiers pro
  // du chantier : leur nomenclature devient des lignes de devis en un geste.
  const equipementsDuChantier = (data.proReports || [])
    .filter((r) => r.jobId === job?.id)
    .flatMap((r) => (r.views || []).map((v) => equipementsVue(v, r.date)?.nomenclature || []))
    .flat();
  const call = async (fn) => {
    if (busy) return;
    B(true);
    M("");
    try {
      await fn();
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  };
  function ready() {
    if (
      !d.lignes.length ||
      d.lignes.some(
        (l) =>
          !l.designation.trim() ||
          !l.unite.trim() ||
          !(Number(l.quantite) > 0) ||
          l.prixUnitaireHT === "" ||
          !Number.isFinite(Number(l.prixUnitaireHT)) ||
          (Number(l.prixUnitaireHT) < 0 && !l.deduction) ||
          Number(l.remisePourcent) < 0 ||
          Number(l.remisePourcent) > 100,
      )
    )
      throw Error(
        "Vérifie les désignations, les unités, les quantités, les prix HT et les remises de chaque ligne.",
      );
    if (
      d.bank?.show &&
      (!bill || d.modePaiement === "virement") &&
      bankError(bank)
    )
      throw Error(bankError(bank));
    if (!d.tax) throw Error("Choisis le régime de TVA du document.");
    if (
      d.tax === "exonere" &&
      !(d.snapshot?.settings || data.settings).tva.mentionNonApplicable.trim()
    )
      throw Error(
        "Renseigne la mention d’exonération dans les réglages de l’entreprise.",
      );
    const recipient = d.snapshot?.client || client;
    if (
      !recipient?.nom.trim() ||
      (!example &&
        (!recipient.adresse.trim() ||
          !recipient.codePostal.trim() ||
          !recipient.ville.trim()))
    )
      throw Error("Complète l’adresse de facturation dans la fiche client.");
    if (!d.conditions?.trim())
      throw Error("Renseigne les conditions de paiement du document.");
    if (
      bill &&
      (!d.dateEcheance ||
        d.dateEcheance < today() ||
        Number(d.acompteVerse) < 0 ||
        Number(d.acompteVerse) > totals.totalTTC)
    )
      throw Error("Vérifie l’échéance et le montant déjà versé.");
    if (!bill && (!d.dateValidite || d.dateValidite < d.dateCreation))
      throw Error("Vérifie la date de validité.");
  }
  function filled(doc) {
    return {
      ...doc,
      ...taxValues(doc),
      lignes: doc.lignes.map((l) => ({
        ...l,
        quantite: Number(l.quantite),
        prixUnitaireHT: Number(l.prixUnitaireHT),
        remisePourcent: Number(l.remisePourcent),
      })),
    };
  }
  function snapshot(doc) {
    return commercialSnapshot(data, job);
  }
  function exp(xml) {
    if (
      draft &&
      bank.show &&
      (!bill || d.modePaiement === "virement") &&
      bankError(bank)
    )
      throw Error(bankError(bank));
    const content = commercialFile(d, data, job, example, xml);
    download(
      content,
      d.numero + (xml ? ".xml" : ".pdf"),
      xml ? "application/xml" : "application/pdf",
    );
  }
  async function persist(next) {
    await save({ ...data, docs: put(data.docs, next) });
    S(next);
  }
  async function changeStatus(status) {
    if (draft) ready();
    const next = {
      ...filled(d),
      statut: status,
      ...(status === "envoye" ? { sentOn: today() } : {}),
      snapshot: d.snapshot || snapshot(d),
    };
    await persist(next);
    M("Statut enregistré.");
  }
  function applyTemplate(id) {
    const t = data.templates.find((x) => x.id === id);
    if (!t) return;
    if (t.lignes) {
      const content = appliquerModele(t);
      S({
        ...d,
        lignes: [...d.lignes, ...content.lignes],
        tax: t.tax,
        notes: content.notes,
        conditions: t.conditions || d.conditions,
      });
    } else
      add(t.items.map((id) => line(data.catalog.find((c) => c.id === id))));
  }
  async function convert(subtype = "standard") {
    const f = invoiceFrom(d, data.docs, subtype, deposit);
    if (!data.docs.some((x) => x.id === f.id))
      await save({ ...data, docs: put(data.docs, f) });
    openDoc(f);
  }
  async function prepareCredit() {
    const f = creditFrom(d, data.docs);
    if (!data.docs.some((x) => x.id === f.id))
      await save({ ...data, docs: put(data.docs, f) });
    openDoc(f);
  }
  const dateKey = bill ? "dateEcheance" : "dateValidite";
  return (
    <Modal
      wide
      dirty={
        draft &&
        JSON.stringify(d) !==
          JSON.stringify(data.docs.find((x) => x.id === d.id) || initial)
      }
      title={
        docName(d) +
        " · " +
        (credit && d.statut === "envoyee" ? "Émis" : statuses[d.statut])
      }
      close={close}
    >
      <div className="form-body">
        <div className="spread">
          <div>
            <b>{job.title}</b>
            <small>
              {client?.nom} · {d.numero}
            </small>
          </div>
          <div className="actions">
            <Button
              icon={Eye}
              onClick={() =>
                setPreview(() => () => commercialFile(d, data, job, example))
              }
            >
              Aperçu du PDF
            </Button>
            {reminder && (
              <Button icon={Bell} onClick={() => setTask(reminder)}>
                Relancer
              </Button>
            )}
          </div>
        </div>
        {draft && !restricted && (
          <>
            <div className="tools">
              <Field
                label="Modèle de devis"
                value={template}
                options={[
                  ["", "Choisir une trame"],
                  ...data.templates.map((t) => [t.id, t.name || t.nom]),
                ]}
                onChange={T}
              />
              <Button
                disabled={!template}
                onClick={() => {
                  applyTemplate(template);
                  T("");
                }}
              >
                Appliquer le modèle
              </Button>
            </div>
            <div className="tools">
              <Field
                label="Catalogue toiture"
                value={item}
                onChange={I}
                options={[
                  ["", "Choisir une prestation ou un matériau"],
                  ...data.catalog.map((c) => [c.id, c.designation]),
                ]}
              />
              <Button
                disabled={!item}
                icon={Plus}
                onClick={() => {
                  add([line(data.catalog.find((c) => c.id === item))]);
                  I("");
                }}
              >
                Ajouter au document
              </Button>
            </div>
            <div className="actions">
              <Button icon={Plus} onClick={() => add([line()])}>
                Ligne libre
              </Button>
              {equipementsDuChantier.length > 0 && (
                <Button
                  icon={Plus}
                  onClick={() =>
                    add(
                      equipementsDuChantier.map((i) => {
                        const c = data.catalog.find((x) => x.designation === i.designation);
                        return {
                          ...line(c || { designation: i.designation, unite: i.unite, type: i.type }),
                          designation: i.detail ? i.designation + " (" + i.detail + ")" : i.designation,
                          quantite: Math.round(i.quantite * 10) / 10,
                        };
                      }),
                    )
                  }
                >
                  Reprendre les équipements repérés ({equipementsDuChantier.length})
                </Button>
              )}
              <Voice
                initialOpen={dictate}
                role="Chaque phrase devient une ligne chiffrée : le catalogue reconnaît l’article et la quantité."
                example="Huit mètres de gouttière zinc et deux descentes"
                apercu={(s) => resumeLignes(parseLines(s, data.catalog))}
                onApply={(s) => add(parseLines(s, data.catalog))}
              />
            </div>
          </>
        )}
        <QuoteLines
          lines={d.lignes}
          frozen={frozen}
          add={add}
          change={change}
          patch={patchLine}
          survol={survol}
          onSurvol={setSurvol}
          remove={(id) =>
            set(
              "lignes",
              d.lignes.filter((l) => l.id !== id),
            )
          }
        />
        <PlanApercu
          reports={(data.proReports || []).filter((r) => r.jobId === job.id)}
          survol={survol}
          onSurvol={setSurvol}
        />
        <div className="pair">
          <Field
            label="TVA du document"
            disabled={frozen}
            options={[
              ["", "À préciser"],
              ["exonere", "Exonération"],
              ["5.5", "5,5 %"],
              ["10", "10 %"],
              ["20", "20 %"],
            ]}
            value={d.tax}
            onChange={(v) => set("tax", v)}
          />
          <Field
            label={bill ? "Échéance" : "Valable jusqu’au"}
            type="date"
            disabled={!draft}
            value={d[dateKey]}
            onChange={(v) => set(dateKey, v)}
          />
        </div>
        <Field
          label="Conditions de paiement"
          value={d.conditions}
          disabled={!draft}
          onChange={(v) => set("conditions", v)}
        />
        <Field
          label="Précisions sur les travaux"
          area
          disabled={!draft}
          value={d.notes}
          onChange={(v) => set("notes", v)}
        />
        {bill && !credit && (
          <div className="pair">
            <Field
              label="Déjà versé avant émission (€)"
              type="number"
              step=".01"
              min="0"
              disabled={!draft}
              value={d.acompteVerse}
              onChange={(v) => set("acompteVerse", Number(v))}
            />
            <Field
              label="Mode de paiement"
              disabled={!draft}
              options={Object.entries(LABELS_MODE_PAIEMENT)}
              value={d.modePaiement}
              onChange={(v) => set("modePaiement", v)}
            />
          </div>
        )}
        {!credit && (!bill || d.modePaiement === "virement") && (
          <section className="bank-box">
            <div className="spread">
              <span>
                <Landmark size={18} /> Coordonnées de virement
              </span>
              <label className="switch">
                <input
                  type="checkbox"
                  disabled={!draft}
                  checked={!!bank.show}
                  onChange={(ev) =>
                    set("bank", { ...bank, show: ev.target.checked })
                  }
                />{" "}
                Afficher sur le PDF
              </label>
            </div>
            {bank.show && (
              <div className="pair">
                <Field
                  label="IBAN du document"
                  value={bank.iban}
                  disabled={!draft}
                  onChange={(v) =>
                    set("bank", { ...bank, iban: v.toUpperCase() })
                  }
                />
                <Field
                  label="BIC du document"
                  value={bank.bic}
                  disabled={!draft}
                  onChange={(v) =>
                    set("bank", { ...bank, bic: v.toUpperCase() })
                  }
                />
              </div>
            )}
          </section>
        )}
        <div className="totals">
          <span>
            Total HT <b>{euro(totals.totalHT)}</b>
          </span>
          <span>
            TVA <b>{d.tax ? euro(totals.totalTVA) : "À préciser"}</b>
          </span>
          <span>
            Total TTC{" "}
            <strong>{d.tax ? euro(totals.totalTTC) : "À préciser"}</strong>
          </span>
          {bill && !credit && (
            <span>
              Reste à encaisser{" "}
              <b>{euro(credited ? 0 : totals.totalTTC - received)}</b>
            </span>
          )}
        </div>
        {credited && (
          <p className="notice">
            Avoir intégral {credited.numero}.
            {received > 0
              ? " Encaissements à régulariser : " + euro(received)
              : ""}
          </p>
        )}
        {draft && !bill && (
          <details>
            <summary>Enregistrer comme modèle réutilisable</summary>
            <div className="tools">
              <Field label="Nom du modèle" value={modelName} onChange={N} />
              <Button
                disabled={!modelName.trim() || !d.lignes.length}
                onClick={() =>
                  call(async () => {
                    const t = {
                      ...creerModeleDepuisContenu(modelName, filled(d), {
                        id: uid(),
                        creeLe: today(),
                      }),
                      tax: d.tax,
                      conditions: d.conditions,
                    };
                    await save({
                      ...data,
                      templates: put(data.templates, t),
                      docs: put(data.docs, d),
                    });
                    N("");
                    M("Modèle enregistré.");
                  })
                }
              >
                Créer le modèle
              </Button>
            </div>
          </details>
        )}
        {bill &&
          !draft &&
          !credit &&
          !data.docs.some(
            (x) => x.creditOf === d.id && x.statut !== "brouillon",
          ) && (
            <>
              <h3>Encaissements</h3>
              {(d.payments || []).map((p) => (
                <small key={p.id}>
                  {p.date} · {euro(p.amount)}
                </small>
              ))}
              {d.statut !== "payee" && (
                <div className="tools">
                  <Field
                    label="Montant reçu (€)"
                    type="number"
                    step=".01"
                    value={pay}
                    onChange={P}
                  />
                  <Button
                    onClick={() =>
                      call(async () => {
                        const cents = Math.round(Number(pay) * 100),
                          due = Math.round((totals.totalTTC - received) * 100);
                        if (!(cents > 0 && cents <= due))
                          throw Error(
                            "Le montant doit être positif et inférieur ou égal au solde.",
                          );
                        await persist({
                          ...d,
                          statut: cents === due ? "payee" : "envoyee",
                          payments: [
                            ...(d.payments || []),
                            { id: uid(), date: today(), amount: cents / 100 },
                          ],
                        });
                        P("");
                        M("Encaissement enregistré.");
                      })
                    }
                  >
                    Enregistrer le règlement
                  </Button>
                </div>
              )}
            </>
          )}
        <div className="actions">
          <Button icon={Download} onClick={() => call(() => exp(false))}>
            Télécharger le PDF
          </Button>
          {bill && !draft && (
            <Button onClick={() => call(() => exp(true))}>
              Exporter le XML
            </Button>
          )}
          {!bill && !draft && (
            <Button
              icon={Copy}
              onClick={() =>
                call(async () => {
                  const base = quoteBlank(job);
                  const q = {
                    ...d,
                    ...dupliquerDevis(filled(d), {
                      nouvelId: base.id,
                      nouveauNumero: base.numero,
                      aujourdHui: today(),
                      validiteJours: 30,
                    }),
                    snapshot: undefined,
                    signature: undefined,
                  };
                  await save({ ...data, docs: put(data.docs, q) });
                  openDoc(q);
                })
              }
            >
              Dupliquer le devis
            </Button>
          )}
        </div>
        {!bill && d.signature && (
          <p className="notice">
            Devis signé par {d.signature.signer} le{" "}
            {new Date(d.signature.at).toLocaleDateString("fr-FR")}.
          </p>
        )}
        {!bill &&
          !d.signature &&
          ["brouillon", "envoye", "accepte"].includes(d.statut) && (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() =>
                call(async () => {
                  if (draft) ready();
                  if (d.dateValidite && d.dateValidite < today())
                    throw Error(
                      "La validité du devis est dépassée. Duplique-le pour proposer une offre à jour.",
                    );
                  const next = {
                    ...filled(d),
                    snapshot: d.snapshot || snapshot(d),
                    statut: "accepte",
                  };
                  setSigning({
                    next,
                    blob: commercialFile(next, data, job, example),
                  });
                })
              }
            >
              Faire signer le devis sur place
            </Button>
          )}
        {signing && (
          <OnSiteSignature
            blob={signing.blob}
            kind="devis"
            reference={d.numero}
            chantier={signing.next.snapshot.title}
            summary={"Montant du devis · " + euro(totals.totalTTC) + " TTC"}
            example={example}
            close={() => setSigning(null)}
            onSign={async (signature) => {
              await persist({ ...signing.next, signature });
              setSigning(null);
              M("Le devis signé est disponible en PDF.");
            }}
          />
        )}
        <div className="actions foot">
          {draft && (
            <Button
              disabled={busy}
              onClick={() =>
                call(async () => {
                  await persist(d);
                  close();
                })
              }
            >
              Enregistrer le brouillon
            </Button>
          )}
          {!bill && draft && (
            <Button
              variant="primary"
              icon={FileText}
              disabled={busy}
              onClick={() => call(() => changeStatus("envoye"))}
            >
              Marquer comme envoyé
            </Button>
          )}
          {!bill && d.statut === "envoye" && (
            <>
              <Button onClick={() => call(() => changeStatus("refuse"))}>
                Marquer refusé
              </Button>
              <Button
                icon={Check}
                variant="primary"
                onClick={() => call(() => changeStatus("accepte"))}
              >
                Marquer accepté
              </Button>
            </>
          )}
          {!bill && d.statut === "accepte" && (
            <>
              {!advance && (
                <Button
                  icon={Receipt}
                  variant="primary"
                  disabled={busy}
                  onClick={() => call(() => convert())}
                >
                  {related.length ? "Ouvrir la facture" : "Créer la facture"}
                </Button>
              )}
              {!related.length && (
                <details>
                  <summary>Facturer un acompte</summary>
                  <div className="tools">
                    <Field
                      label="Acompte à facturer HT (€)"
                      type="number"
                      min=".01"
                      step=".01"
                      value={deposit}
                      onChange={A}
                    />
                    <Button
                      disabled={busy}
                      onClick={() => call(() => convert("acompte"))}
                    >
                      Créer la facture d’acompte
                    </Button>
                  </div>
                </details>
              )}
              {advance && (
                <>
                  <Button onClick={() => openDoc(advance)}>
                    Ouvrir la facture d’acompte
                  </Button>
                  <Button
                    disabled={advance.statut !== "payee"}
                    onClick={() => call(() => convert("solde"))}
                  >
                    {related.some((x) => x.subtype === "solde")
                      ? "Ouvrir la facture de solde"
                      : "Créer la facture de solde"}
                  </Button>
                </>
              )}
            </>
          )}

          {bill && !draft && !credit && (
            <Button onClick={() => call(prepareCredit)}>
              {data.docs.some((x) => x.creditOf === d.id)
                ? "Ouvrir l’avoir"
                : "Préparer un avoir intégral"}
            </Button>
          )}
          {bill && draft && (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() =>
                call(async () => {
                  ready();
                  const next = await issue({
                    ...filled(d),
                    snapshot: d.snapshot || snapshot(d),
                  });
                  S(next);
                  M(credit ? "Avoir émis." : "Facture émise.");
                })
              }
            >
              {credit ? "Émettre l’avoir" : "Émettre la facture"}
            </Button>
          )}
        </div>
        {!reminder &&
          (data.followups || []).find((x) => x.id === d.kind + "-" + d.id)
            ?.history?.length > 0 && (
            <details>
              <summary>Historique des relances</summary>
              {data.followups
                .find((x) => x.id === d.kind + "-" + d.id)
                .history.map((h) => (
                  <p key={h.id}>
                    {h.date} · {h.channel} · {h.subject}
                  </p>
                ))}
            </details>
          )}
        {msg && (
          <p className="notice" role="status">
            {msg}
          </p>
        )}
      </div>
      {preview && (
        <PdfPreview
          name={d.numero}
          make={preview}
          close={() => setPreview(null)}
        />
      )}
      {task && (
        <MessageEditor
          task={task}
          data={data}
          save={save}
          close={() => setTask(null)}
        />
      )}
    </Modal>
  );
}
