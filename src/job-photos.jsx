import React, { useState, useEffect } from "react";
import { Camera, Images, Plus, Check, Download, Map } from "lucide-react";
import { VueAerienne } from "./vue-aerienne";
import { Button, Field, Empty, Modal, Section, readAttachment } from "./ui";
import { photoAccept, validatePhotos } from "./photo-inbox";
import { put, uid, today, dateFr } from "./model";
export function photoData(photo, data) {
  return (
    photo.data || data.photos?.find((x) => x.id === photo.sourcePhotoId)?.data
  );
}
export function PhotoImport({
  data,
  save,
  initialJob = "",
  shared,
  done,
  close,
}) {
  const [job, J] = useState(
      initialJob || (data.jobs.length === 1 && data.jobs[0].id) || "",
    ),
    [files, F] = useState(shared?.files || []),
    [role, R] = useState("detail"),
    [zone, Z] = useState(""),
    [msg, M] = useState(""),
    [busy, B] = useState(false);
  function selected(list) {
    try {
      validatePhotos(list);
      F(list);
      M("");
    } catch (e) {
      M(e.message);
    }
  }
  useEffect(() => {
    if (shared) return;
    const paste = (ev) => {
      const items = [...(ev.clipboardData?.files || [])];
      if (items.length) {
        ev.preventDefault();
        selected(items);
      }
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [shared]);
  async function pastePhotos() {
    try {
      const contents = await navigator.clipboard.read(),
        images = [];
      for (const item of contents) {
        const type = item.types.find((t) => photoAccept.split(",").includes(t));
        if (type) {
          const blob = await item.getType(type);
          images.push(
            new File(
              [blob],
              "Photo-" + (images.length + 1) + "." + type.split("/")[1],
              { type },
            ),
          );
        }
      }
      if (!images.length) throw Error();
      selected(images);
    } catch {
      M(
        "Aucune image accessible dans le presse-papiers. Utilise Choisir des photos.",
      );
    }
  }
  async function submit() {
    if (busy) return;
    B(true);
    try {
      if (!job || !data.jobs.some((j) => j.id === job))
        throw Error("Choisis le chantier destinataire.");
      validatePhotos(files);
      const additions = [];
      for (const [i, f] of files.entries()) {
        const bitmap = await createImageBitmap(f).catch(() => {
          throw Error("Photo illisible : " + f.name);
        });
        bitmap.close();
        const ph = await readAttachment(f);
        additions.push({
          ...ph,
          id: shared ? shared.id + "-" + i : ph.id,
          jobId: job,
          type: role,
          zone: zone.trim(),
          date: today(),
        });
      }
      const current = data.photos || [];
      const fresh = additions.filter(
        (p) => !current.some((old) => old.id === p.id),
      );
      if (fresh.length) await save({ ...data, photos: [...fresh, ...current] });
      await done(job);
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <Modal
      title={
        shared
          ? "Classer les photos partagées"
          : "Ajouter des photos au chantier"
      }
      close={close}
      dirty={!shared && !!files.length}
    >
      <div className="form-body">
        {!shared && (
          <div className="actions">
            {[
              [Camera, "Prendre une photo", true],
              [Images, "Choisir des photos", false],
            ].map(([Icon, label, capture]) => (
              <label className="btn upload" key={label}>
                <Icon size={17} />
                {label}
                <input
                  aria-label={label}
                  type="file"
                  accept={photoAccept}
                  multiple={!capture}
                  capture={capture ? "environment" : undefined}
                  onChange={(e) => {
                    if (e.target.files.length) selected([...e.target.files]);
                  }}
                />
              </label>
            ))}
          </div>
        )}
        {!shared && navigator.clipboard?.read && (
          <Button onClick={pastePhotos}>Coller une photo copiée</Button>
        )}
        {!shared &&
          /iPad|iPhone/.test(navigator.userAgent) &&
          /^https?:$/.test(location.protocol) && (
            <details>
              <summary>Raccourci de partage sur iPhone</summary>
              <p>
                Dans Raccourcis, crée un raccourci qui reçoit des images depuis
                la feuille de partage, copie l’image dans le presse-papiers
                local puis ouvre cette adresse.
              </p>
              <code>{location.origin + "/?action=photos"}</code>
              <p>
                Depuis Photos, partage vers ce raccourci, puis touche « Coller
                une photo copiée » et choisis le chantier. Pour un lot, utilise
                la photothèque.
              </p>
            </details>
          )}
        {files.length > 0 && (
          <p>
            {files.length} photo{files.length > 1 ? "s" : ""} sélectionnée
            {files.length > 1 ? "s" : ""} · {files[0].name}
          </p>
        )}
        <Field
          label="Chantier destinataire"
          options={[
            ["", "Choisir le chantier"],
            ...data.jobs.map((j) => [j.id, j.title + " · " + j.address]),
          ]}
          value={job}
          onChange={J}
        />
        <div className="pair">
          <Field
            label="Zone ou emplacement"
            value={zone}
            onChange={Z}
            placeholder="Versant côté cour"
          />
          <Field
            label="Type de prise de vue"
            value={role}
            options={[
              ["detail", "Vue du chantier"],
              ["avant", "Avant"],
              ["apres", "Après"],
            ]}
            onChange={R}
          />
        </div>
        {!data.jobs.length && (
          <p>Crée un premier chantier pour y classer tes photos.</p>
        )}
        <Button
          variant="primary"
          icon={Check}
          disabled={!job || !files.length || busy}
          onClick={submit}
        >
          {busy ? "Classement en cours…" : "Classer dans le chantier"}
        </Button>
        {msg && (
          <p role="alert" className="notice">
            {msg}
          </p>
        )}
      </div>
    </Modal>
  );
}
export function JobGallery({ job, data, add, inspect, ajouterCapture }) {
  const photos = (data.photos || []).filter((p) => p.jobId === job.id);
  const [vue, setVue] = useState(false);
  const avant = photos.filter((p) => p.type === "avant");
  const apres = photos.filter((p) => p.type === "apres");
  const autres = photos.filter((p) => p.type !== "avant" && p.type !== "apres");

  function colonne(titre, images) {
    return (
      <section className="photos-colonne" aria-label={titre}>
        <h4>{titre} <small>{images.length}</small></h4>
        <div className="job-gallery">
          {images.map((p) => (
            <button key={p.id} onClick={() => inspect(p)}>
              <img loading="lazy" src={p.data} alt={p.nom} />
              <b>{p.zone || p.nom}</b>
              <small>{dateFr(p.date)}</small>
            </button>
          ))}
        </div>
      </section>
    );
  }
  return (
    <Section
      title="Photos du chantier"
      action={
        <div className="actions">
          {ajouterCapture && job.address && (
            <Button icon={Map} variant="subtle" onClick={() => setVue(true)}>
              Vue aérienne
            </Button>
          )}
          <Button icon={Plus} onClick={add}>
            Ajouter des photos
          </Button>
        </div>
      }
    >
      {vue && (
        <VueAerienne
          adresse={job.address}
          close={() => setVue(false)}
          onCapture={({ data: image, nom }) =>
            ajouterCapture({
              id: crypto.randomUUID(),
              nom,
              data: image,
              type: "detail",
              zone: "Vue aérienne",
              date: today(),
            })
          }
        />
      )}
      {photos.length ? (
        <div className="photos-colonnes">
          {(avant.length > 0 || apres.length > 0) && (
            <div className="photos-colonnes deux">
              {colonne("Avant", avant)}
              {colonne("Après", apres)}
            </div>
          )}
          {autres.length > 0 && colonne("Vues et détails", autres)}
        </div>
      ) : (
        <Empty>
          Prends une photo ou choisis plusieurs images dans la photothèque.
        </Empty>
      )}
    </Section>
  );
}
export function PickJobPhotos({ photos, used, select, close }) {
  const [ids, S] = useState([]);
  return (
    <Modal title="Photos du chantier" close={close}>
      <div className="form-body">
        <div className="job-gallery">
          {photos.map((p) => (
            <label key={p.id}>
              <img loading="lazy" src={p.data} alt={p.nom} />
              <input
                type="checkbox"
                disabled={used.includes(p.id)}
                checked={ids.includes(p.id) || used.includes(p.id)}
                onChange={(e) =>
                  S(
                    e.target.checked
                      ? [...ids, p.id]
                      : ids.filter((id) => id !== p.id),
                  )
                }
              />{" "}
              {p.zone || p.nom}
            </label>
          ))}
        </div>
        <Button
          variant="primary"
          disabled={!ids.length}
          onClick={() =>
            select(
              photos
                .filter((p) => ids.includes(p.id))
                .map((p) => ({
                  id: uid(),
                  nom: p.nom,
                  type: p.type,
                  sourcePhotoId: p.id,
                })),
            )
          }
        >
          Ajouter les photos à la zone
        </Button>
      </div>
    </Modal>
  );
}
