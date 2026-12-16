import React, { useState } from "react";
import { Plus, Download, Archive, Eye, Trash2, Check } from "lucide-react";
import { Modal, Field, Button, Voice, Files, readAttachment } from "./ui";
import { reportFile, jobReferralFile } from "./document-files";
import { repartirCompteRendu, resumeCompteRendu } from "./dictee";
import { photoDecisions, photoChannels } from "./photo-permissions";
import { OnSiteSignature } from "./signature";
import { PdfPreview } from "./pdf-preview";
import { Aftercare, MessageEditor } from "./followup-ui";
import { zipSync } from "fflate";
import { download, un64 } from "./vault";
import { zoneBlank, put, today, uid } from "./model";
import { PickJobPhotos, photoData } from "./job-photos";
const roles = {
  detail: "Vue d’ensemble ou détail",
  avant: "Avant",
  apres: "Après",
};
function safeName(s) {
  return (s || "chantier")
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9.-]+/g, "-")
    .slice(0, 100);
}
export function Report({
  initial,
  job,
  data,
  save,
  close,
  example,
  dictate = false,
  openReport,
}) {
  const [r, S] = useState(() => structuredClone(initial)),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  const [preview, setPreview] = useState(null),
    [task, setTask] = useState(null),
    [attachment, showAttachment] = useState(null);
  const [signing, setSigning] = useState(null);
  const frozen = !!(r.remis || r.signature);
  const [picking, pick] = useState(null);
  const gallery = (data.photos || []).filter((p) => p.jobId === job.id);
  const client =
      r.delivery?.client || data.clients.find((c) => c.id === job.clientId),
    e = r.delivery?.entreprise || data.settings.entreprise;
  const run = async (fn) => {
    if (busy) return;
    B(true);
    M("");
    try {
      await fn();
    } catch (ex) {
      M(ex.message);
    } finally {
      B(false);
    }
  };
  const set = (k, v) => S((prev) => ({ ...prev, [k]: v }));
  const zone = (id, fn) =>
    S((prev) => ({
      ...prev,
      zones: prev.zones.map((z) => (z.id === id ? fn(z) : z)),
    }));
  // Ajoute des photos d'un rôle donné à une zone : autant qu'on veut.
  const ajouterPhotos = (zoneId, type, files) =>
    run(async () => {
      const items = await Promise.all(
        files.map(async (f) => {
          if (!["image/jpeg", "image/png", "image/webp"].includes(f.type))
            throw Error("Choisis une photo JPEG, PNG ou WebP.");
          const bitmap = await createImageBitmap(f);
          bitmap.close();
          return { ...(await readAttachment(f)), type };
        }),
      );
      zone(zoneId, (a) => ({ ...a, photos: [...a.photos, ...items] }));
    });
  const saveReport = (next) =>
    save({ ...data, reports: put(data.reports, next) });
  function deliverySnapshot() {
    return (
      r.delivery || {
        client: structuredClone(client),
        entreprise: structuredClone(e),
        contactSettings: {
          entreprise: structuredClone(e),
          review: data.settings.review,
        },
        title: job.title,
        address: job.address,
      }
    );
  }
  function checkReport() {
    if (!r.date) throw Error("Renseigne la date de visite.");
    if (
      !r.observations.trim() &&
      !r.travaux.trim() &&
      !r.zones.some((z) => z.note || z.photos.length)
    )
      throw Error("Ajoute un constat, des travaux ou une photo au rapport.");
  }
  async function make(zip) {
    checkReport();
    if (!frozen) await saveReport(r);
    const pdf = new Uint8Array(
      await (await reportFile(r, data, job, example)).arrayBuffer(),
    );
    const name = safeName(r.type + "-" + job.title);
    if (!zip) {
      download(pdf, name + ".pdf", "application/pdf");
      M("Rapport PDF préparé.");
      return;
    }
    const files = { ["Rapport/" + name + ".pdf"]: pdf };
    if (r.type === "Fin de travaux" && r.includeContact)
      files["Rapport/Apres-votre-chantier.pdf"] = new Uint8Array(
        await jobReferralFile(r, data, job, example).arrayBuffer(),
      );
    for (const [i, a] of r.annexes.entries())
      files["Annexes/" + (i + 1) + "-" + safeName(a.nom)] = un64(
        a.data.split(",")[1],
      );
    for (const [i, z] of r.zones.entries())
      for (const [j, ph] of z.photos.entries()) {
        const source = photoData(ph, data);
        const ext = source
          .slice(5, source.indexOf(";"))
          .split("/")[1]
          ?.replace("jpeg", "jpg");
        files[
          "Photos/" +
            (i + 1) +
            "-" +
            safeName(z.name) +
            "/" +
            (j + 1) +
            "-" +
            ph.type +
            "-" +
            safeName(ph.nom) +
            "." +
            ext
        ] = un64(source.split(",")[1]);
      }
    download(zipSync(files, { level: 0 }), name + ".zip", "application/zip");
    M("Dossier de remise préparé avec les originaux.");
  }

  return (
    <Modal
      wide
      dirty={
        JSON.stringify(r) !==
        JSON.stringify(data.reports.find((x) => x.id === r.id) || initial)
      }
      title={r.type}
      close={close}
    >
      <div className="form-body">
        <div className="spread">
          <div>
            <b>{job.title}</b>
            <div>
              <Button
                icon={Eye}
                onClick={() =>
                  setPreview(() => () => reportFile(r, data, job, example))
                }
              >
                Aperçu du rapport
              </Button>
            </div>
          </div>
          <span className="tag">
            {r.remis ? "Remis le " + r.remis : "En préparation"}
          </span>
        </div>
        {frozen && (
          <Button
            onClick={() =>
              run(async () => {
                const copy = {
                  ...structuredClone(r),
                  id: uid(),
                  remis: "",
                  delivery: undefined,
                  signature: undefined,
                  consent: undefined,
                  date: today(),
                };
                await saveReport(copy);
                openReport(copy);
              })
            }
          >
            Créer une nouvelle version
          </Button>
        )}
        <fieldset className="report-content" disabled={frozen}>
          <div className="pair">
            <Field
              label="Type de rapport"
              value={r.type}
              options={["Diagnostic de fuite", "Fin de travaux"]}
              onChange={(v) => set("type", v)}
            />
            <Field
              label="Date de visite"
              value={r.date}
              type="date"
              onChange={(v) => set("date", v)}
            />
          </div>
          <Voice
            initialOpen={dictate}
            role="Une phrase, plusieurs champs : les mots « constat », « travaux », « réserve » et « suite » rangent la dictée au bon endroit."
            example="Constat : faîtage descellé. Travaux : trois faîtières reposées. Réserve : solin à revoir."
            apercu={(v) => resumeCompteRendu(repartirCompteRendu(v))}
            onApply={(v) => {
              const { champs } = repartirCompteRendu(v);
              S((prev) => {
                const next = { ...prev };
                for (const [k, valeur] of Object.entries(champs))
                  next[k] = [prev[k], valeur].filter(Boolean).join("\n");
                return next;
              });
            }}
          />
          {[
            ["observations", "Constats sur place"],
            ["travaux", "Travaux réalisés"],
            ["reserves", "Réserves"],
            ["suite", "Conseils et suite à donner"],
          ].map(([k, label]) => (
            <Field
              key={k}
              area
              label={label}
              value={r[k]}
              onChange={(v) => set(k, v)}
            />
          ))}
          <div className="spread">
            <h3>Relevé par zone</h3>
            <Button
              icon={Plus}
              onClick={() => set("zones", [...r.zones, zoneBlank()])}
            >
              Ajouter une zone
            </Button>
          </div>
          {r.zones.map((z, i) => (
            <fieldset className="zone" key={z.id}>
              <legend>Zone {i + 1}</legend>
              <Field
                label="Zone du toit"
                value={z.name}
                onChange={(v) => zone(z.id, (a) => ({ ...a, name: v }))}
                placeholder="Noue côté jardin"
              />
              <Field
                label="Observation de la zone"
                area
                value={z.note}
                onChange={(v) => zone(z.id, (a) => ({ ...a, note: v }))}
              />
              <Voice
                role="La phrase complète l’observation de cette zone, et elle seule."
                example="Raccord à vérifier au pied de la cheminée"
                onApply={(v) =>
                  zone(z.id, (a) => ({
                    ...a,
                    note: [a.note, v].filter(Boolean).join(" "),
                  }))
                }
              />
              {!!gallery.length && (
                <Button onClick={() => pick(z.id)}>
                  Choisir dans les photos du chantier
                </Button>
              )}
              {/* Avant et Après côte à côte, autant de photos qu'on veut
                  de chaque côté ; les détails en dessous. */}
              {[["avant", "apres"], ["detail"]].map((groupe) => {
                const cols = groupe;
                return (
                  <div className={"photos-colonnes" + (cols.length === 2 ? " deux" : "")} key={groupe[0]}>
                    {cols.map((t) => (
                      <div className="photos-colonne" key={t}>
                        <h4>
                          {roles[t]}
                          <small>{z.photos.filter((ph) => ph.type === t).length || ""}</small>
                        </h4>
                        <div className="photos">
                          {z.photos.filter((ph) => ph.type === t).map((ph) => (
                      <div className="photo" key={ph.id}>
                        <img
                          src={photoData(ph, data)}
                          alt={ph.nom || roles[ph.type]}
                        />
                        <Button
                          variant="subtle"
                          onClick={() =>
                            zone(z.id, (a) => ({
                              ...a,
                              photos: a.photos.map((f) =>
                                f.id === ph.id ? { ...f, type: ph.type === "avant" ? "apres" : "avant" } : f,
                              ),
                            }))
                          }
                        >
                          {ph.type === "avant" ? "Passer en Après" : "Passer en Avant"}
                        </Button>
                        <Field
                          label="Légende"
                          value={ph.nom}
                          onChange={(v) =>
                            zone(z.id, (a) => ({
                              ...a,
                              photos: a.photos.map((f) =>
                                f.id === ph.id ? { ...f, nom: v } : f,
                              ),
                            }))
                          }
                        />
                        <Button
                          variant="subtle"
                          icon={Trash2}
                          onClick={() =>
                            zone(z.id, (a) => ({
                              ...a,
                              photos: a.photos.filter((f) => f.id !== ph.id),
                            }))
                          }
                        >
                          Retirer
                        </Button>
                      </div>
                          ))}
                        </div>
                        <Files
                          label={t === "detail" ? "Ajouter un détail" : "Ajouter " + roles[t].toLowerCase()}
                          accept="image/jpeg,image/png,image/webp"
                          multiple
                          onFiles={(files) => ajouterPhotos(z.id, t, files)}
                        />
                      </div>
                    ))}
                  </div>
                );
              })}
            </fieldset>
          ))}
          <h3>Pièces à remettre</h3>
          {r.type === "Fin de travaux" && (
            <label className="switch">
              <input
                type="checkbox"
                checked={!!r.includeContact}
                onChange={(ev) => set("includeContact", ev.target.checked)}
              />{" "}
              Joindre le feuillet avis et recommandations au ZIP
            </label>
          )}
          {r.annexes.map((a) => (
            <div className="spread" key={a.id}>
              <span>{a.nom}</span>
              <Button
                variant="subtle"
                onClick={() =>
                  set(
                    "annexes",
                    r.annexes.filter((x) => x.id !== a.id),
                  )
                }
              >
                Retirer
              </Button>
            </div>
          ))}
          <Files
            label="Joindre des annexes"
            multiple
            onFiles={(files) =>
              run(async () => {
                const added = await Promise.all(files.map(readAttachment));
                S((prev) => ({
                  ...prev,
                  annexes: [...prev.annexes, ...added],
                }));
              })
            }
          />
        </fieldset>
        {r.annexes.some(
          (a) =>
            /^data:(application\/pdf|image\/(png|jpeg|webp))[,;]/i.test(
              a.data,
            ) || /\.pdf$/i.test(a.nom),
        ) && (
          <section className="annex-list">
            <h3>Aperçu des annexes</h3>
            {r.annexes
              .filter(
                (a) =>
                  /^data:(application\/pdf|image\/(png|jpeg|webp))[,;]/i.test(
                    a.data,
                  ) || /\.pdf$/i.test(a.nom),
              )
              .map((a) => (
                <Button
                  key={a.id}
                  icon={Eye}
                  onClick={() =>
                    showAttachment({
                      item: a,
                      make: () =>
                        new Blob([un64(a.data.split(",")[1])], {
                          type: "application/pdf",
                        }),
                    })
                  }
                >
                  {a.nom}
                </Button>
              ))}
          </section>
        )}
        {attachment &&
          (/^data:image\//.test(attachment.item.data) ? (
            <Modal
              title={attachment.item.nom}
              close={() => showAttachment(null)}
              wide
            >
              <img
                className="annex-img"
                src={attachment.item.data}
                alt={attachment.item.nom}
              />
            </Modal>
          ) : (
            <PdfPreview
              name={attachment.item.nom.replace(/\.pdf$/i, "")}
              make={attachment.make}
              close={() => showAttachment(null)}
            />
          ))}
        {(r.signature?.photoChoices || r.consent) && (
          <section
            className="signature-permissions"
            aria-label="Autorisations photo enregistrées"
          >
            <h3>
              {r.signature?.photoChoices
                ? "Choix du client à la signature"
                : "Autorisations photo consignées auparavant"}
            </h3>
            {r.signature?.photoChoices ? (
              photoDecisions(r.signature.photoChoices).map((line) => (
                <p key={line}>{line}</p>
              ))
            ) : (
              <>
                {photoChannels.map(({ key, label }) => (
                  <p key={key}>
                    {label} ·{" "}
                    {{ accord: "Accord consigné", refuse: "Refus consigné" }[
                      r.consent[key]
                    ] || "Non renseigné"}
                  </p>
                ))}
                {r.consent.reference && <p>{r.consent.reference}</p>}
              </>
            )}
          </section>
        )}
        {r.signature && (
          <p className="notice">
            Réception signée par {r.signature.signer} le{" "}
            {new Date(r.signature.at).toLocaleDateString("fr-FR")}.
          </p>
        )}
        {r.type === "Fin de travaux" && !r.signature && (
          <Button
            variant="primary"
            disabled={busy}
            onClick={() =>
              run(async () => {
                checkReport();
                const next = { ...r, delivery: deliverySnapshot() };
                setSigning({
                  next,
                  makeReceipt: (choices) =>
                    reportFile(next, data, job, example, choices),
                });
              })
            }
          >
            Faire signer la réception sur place
          </Button>
        )}
        {signing && (
          <OnSiteSignature
            makeReceipt={signing.makeReceipt}
            kind="reception"
            reference={
              "Réception du " +
              new Date(r.date + "T12:00:00").toLocaleDateString("fr-FR")
            }
            chantier={signing.next.delivery.title}
            summary={
              r.reserves?.trim()
                ? "Réserves consignées · " + r.reserves
                : "Aucune réserve consignée."
            }
            example={example}
            close={() => setSigning(null)}
            onSign={async (signature) => {
              const signed = { ...signing.next, signature };
              await saveReport(signed);
              S(signed);
              setSigning(null);
              M("Le procès-verbal signé est disponible en PDF.");
            }}
          />
        )}
        <div className="actions foot">
          <Button
            icon={Download}
            disabled={busy}
            onClick={() => run(() => make(false))}
          >
            Télécharger le rapport PDF
          </Button>
          <Button
            icon={Archive}
            disabled={busy}
            onClick={() => run(() => make(true))}
          >
            Exporter le dossier ZIP
          </Button>
          {!frozen && (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await saveReport(r);
                  close();
                })
              }
            >
              Enregistrer le rapport
            </Button>
          )}
        </div>
        {!r.remis ? (
          <Button
            icon={Check}
            disabled={busy}
            onClick={() =>
              run(async () => {
                if (
                  !r.observations.trim() &&
                  !r.travaux.trim() &&
                  !r.zones.length
                )
                  throw Error("Complète d’abord le rapport.");
                if (!r.date) throw Error("Renseigne la date de visite.");
                const next = {
                  ...r,
                  remis: today(),
                  delivery: deliverySnapshot(),
                };
                await saveReport(next);
                S(next);
                M("Remise enregistrée.");
              })
            }
          >
            Marquer comme remis au client
          </Button>
        ) : null}
        {(r.type === "Fin de travaux" || r.remis) && (
          <Aftercare
            r={r}
            job={job}
            data={data}
            example={example}
            onOpen={setTask}
          />
        )}
        {preview && (
          <PdfPreview
            name={r.type + " – " + job.title}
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
        {msg && (
          <p className="notice" role="status">
            {msg}
          </p>
        )}
      </div>
      {picking && (
        <PickJobPhotos
          photos={gallery}
          used={
            r.zones
              .find((z) => z.id === picking)
              ?.photos.map((p) => p.sourcePhotoId) || []
          }
          close={() => pick(null)}
          select={(items) => {
            zone(picking, (z) => ({ ...z, photos: [...z.photos, ...items] }));
            pick(null);
          }}
        />
      )}
    </Modal>
  );
}
