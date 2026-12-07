import React, { useState } from "react";
import { Download, MapPin, FilePlus2, Check } from "lucide-react";
import { Modal, Button, Field, Voice } from "./ui";
import { line, parseLines, put, quoteBlank, uid } from "./model";
import { groups } from "./quote-lines";

export function PhotoConstat({ photo, job, data, save, openDoc, close }) {
  const [pin, setPin] = useState(null),
    [proposal, setProposal] = useState(null),
    [target, setTarget] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pins = photo.pins || [];
  const drafts = data.docs.filter(
    (d) => d.jobId === job.id && d.kind === "devis" && d.statut === "brouillon",
  );
  const linked =
    pin &&
    data.docs.find(
      (d) =>
        d.kind === "devis" &&
        d.id === pin.quoteId &&
        d.lignes.some((l) => l.constatId === pin.id),
    );
  const dirty =
    !!pin &&
    (JSON.stringify(pins.find((p) => p.id === pin.id)) !==
      JSON.stringify(pin) ||
      !!proposal);
  function select(p) {
    if (dirty && !window.confirm("Abandonner les modifications de ce repère ?"))
      return;
    setPin(p);
    setProposal(null);
    setTarget(drafts.length === 1 ? drafts[0].id : "");
    setError("");
  }
  function place(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const clamp = (n) => Math.min(1, Math.max(0, n));
    const xy =
      event.detail === 0
        ? { x: 0.5, y: 0.5 }
        : {
            x: clamp((event.clientX - box.left) / box.width),
            y: clamp((event.clientY - box.top) / box.height),
          };
    if (pin && !pins.some((p) => p.id === pin.id)) setPin({ ...pin, ...xy });
    else select({ id: uid(), ...xy, note: "" });
  }
  function propose(note = pin.note) {
    const [suggested] = parseLines(note, data.catalog);
    const matched = data.catalog.find(
      (c) => c.designation === suggested?.designation,
    );
    setProposal(
      matched
        ? { ...line(matched), quantite: suggested.quantite }
        : line({ designation: note.trim() }),
    );
    setError("");
  }
  // Dictée : la phrase devient le constat, et si le catalogue y reconnaît un
  // article, la ligne chiffrée est préparée dans la foulée.
  function dicter(v) {
    const note = [pin.note, v].filter(Boolean).join(" ").trim();
    setPin({ ...pin, note });
    const [suggested] = parseLines(note, data.catalog);
    const matched = data.catalog.find(
      (c) => c.designation === suggested?.designation,
    );
    setProposal(
      matched ? { ...line(matched), quantite: suggested.quantite } : null,
    );
    setError("");
  }
  async function record(withLine) {
    if (busy || !pin.note.trim()) return;
    setBusy(true);
    setError("");
    try {
      let nextPin = { ...pin, note: pin.note.trim() },
        doc;
      if (withLine) {
        if (linked) throw Error("Ce repère possède déjà une ligne de devis.");
        if (
          !proposal.designation.trim() ||
          !proposal.unite.trim() ||
          !(Number(proposal.quantite) > 0) ||
          !Number.isFinite(Number(proposal.quantite)) ||
          !Number.isFinite(Number(proposal.prixUnitaireHT)) ||
          Number(proposal.prixUnitaireHT) < 0
        )
          throw Error(
            "Vérifie la désignation, la quantité, l’unité et le prix.",
          );
        const draft = target
          ? drafts.find((d) => d.id === target)
          : {
              ...quoteBlank(job),
              conditions: data.settings.defauts.conditionsPaiement,
            };
        if (!draft) throw Error("Rouvre le devis en brouillon.");
        doc = {
          ...draft,
          lignes: [
            ...draft.lignes,
            {
              ...proposal,
              designation: proposal.designation.trim(),
              quantite: Number(proposal.quantite),
              constatId: pin.id,
              photoId: photo.id,
            },
          ],
        };
        nextPin.quoteId = doc.id;
      }
      const updated = { ...photo, pins: put(pins, nextPin) };
      await save({
        ...data,
        photos: put(data.photos, updated),
        docs: doc ? put(data.docs, doc) : data.docs,
      });
      if (doc) openDoc(doc);
      else {
        setPin(nextPin);
        setProposal(null);
      }
    } catch (ex) {
      setError(ex.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal wide title={photo.zone || photo.nom} close={close} dirty={dirty}>
      <div className="form-body">
        <p>Touche la zone de fuite sur la photo pour y placer un repère.</p>
        <div className="constat-picture">
          <div className="constat-image">
            <button
              className="constat-target"
              aria-label="Placer un repère sur la photo"
              onClick={place}
              onKeyDown={(e) => {
                if (pin && e.key.startsWith("Arrow")) {
                  e.preventDefault();
                  const step = e.shiftKey ? 0.05 : 0.01;
                  const delta = {
                    ArrowDown: [0, step],
                    ArrowUp: [0, -step],
                    ArrowRight: [step, 0],
                    ArrowLeft: [-step, 0],
                  }[e.key];
                  if (delta)
                    setPin({
                      ...pin,
                      x: Math.max(0, Math.min(1, pin.x + delta[0])),
                      y: Math.max(0, Math.min(1, pin.y + delta[1])),
                    });
                }
              }}
            >
              <img src={photo.data} alt={photo.nom} />
            </button>
            {(pin ? [...pins.filter((p) => p.id !== pin.id), pin] : pins).map(
              (p) => (
                <button
                  key={p.id}
                  className={
                    "constat-pin" + (p.id === pin?.id ? " selected" : "")
                  }
                  style={{ left: p.x * 100 + "%", top: p.y * 100 + "%" }}
                  aria-label={"Repère · " + (p.note || "nouveau constat")}
                  onClick={() => {
                    if (p.id !== pin?.id) select(p);
                  }}
                >
                  <MapPin size={18} />
                </button>
              ),
            )}
          </div>
        </div>
        {pin && (
          <section className="constat-form">
            <Field
              label="Constat sur la photo"
              area
              value={pin.note}
              onChange={(note) => {
                setPin({ ...pin, note });
                setProposal(null);
              }}
              placeholder="Solin fissuré au pied de la cheminée"
            />
            <Voice
              role="La phrase devient le constat ; si le catalogue y reconnaît un article, la ligne de devis est préparée."
              example="Solin fissuré sur trois mètres"
              onApply={dicter}
            />
            {!proposal && (
              <div className="actions">
                <Button
                  icon={Check}
                  disabled={busy || !pin.note.trim() || !dirty}
                  onClick={() => record(false)}
                >
                  Enregistrer le constat
                </Button>
                {linked ? (
                  <Button
                    onClick={() => {
                      if (
                        !dirty ||
                        window.confirm(
                          "Ouvrir le devis sans enregistrer les modifications ?",
                        )
                      )
                        openDoc(linked);
                    }}
                  >
                    Ouvrir le devis lié
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    icon={FilePlus2}
                    disabled={!pin.note.trim()}
                    onClick={propose}
                  >
                    Préparer une ligne de devis
                  </Button>
                )}
              </div>
            )}
            {proposal && (
              <>
                <Field
                  label="Devis destinataire"
                  value={target}
                  onChange={setTarget}
                  options={[
                    ["", "Nouveau devis"],
                    ...drafts.map((d) => [d.id, d.numero]),
                  ]}
                />
                <Field
                  label="Prestation à chiffrer"
                  value={proposal.designation}
                  onChange={(designation) =>
                    setProposal({ ...proposal, designation })
                  }
                />
                <Field
                  label="Catégorie"
                  value={proposal.type}
                  options={groups.map(([id, label]) => [id, label])}
                  onChange={(type) => setProposal({ ...proposal, type })}
                />
                <div className="pair">
                  {[
                    ["quantite", "Quantité"],
                    ["unite", "Unité"],
                    ["prixUnitaireHT", "Prix unitaire HT (€)"],
                  ].map(([k, label]) => (
                    <Field
                      key={k}
                      label={label}
                      type={k === "unite" ? "text" : "number"}
                      step="any"
                      value={proposal[k]}
                      onChange={(v) => setProposal({ ...proposal, [k]: v })}
                    />
                  ))}
                </div>
                <Button
                  variant="primary"
                  disabled={busy}
                  onClick={() => record(true)}
                >
                  Ajouter la ligne au brouillon
                </Button>
              </>
            )}
          </section>
        )}
        {error && <p role="alert">{error}</p>}
        <a className="btn" href={photo.data} download={photo.nom}>
          <Download size={16} /> Télécharger l’original
        </a>
      </div>
    </Modal>
  );
}
