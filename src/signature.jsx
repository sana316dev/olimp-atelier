import React, { useMemo, useRef, useState } from "react";
import { PenLine, RotateCcw, Eye } from "lucide-react";
import { Button, Field, Modal } from "./ui";
import { PdfPreview } from "./pdf-preview";
import { photoPurpose, photoChannels } from "./photo-permissions";
import { signPdf, signatureConsent } from "./signature-file";

export function OnSiteSignature({
  blob,
  makeReceipt,
  kind,
  reference,
  chantier,
  summary,
  example,
  onSign,
  close,
}) {
  const [name, N] = useState(""),
    [consent, C] = useState(false),
    [paths, P] = useState([]),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [preview, V] = useState(false);
  const [photoChoices, setPhotoChoices] = useState({
    web: false,
    social: false,
  });
  const [traceHint, setTraceHint] = useState("");
  const pointer = useRef(null),
    strokes = useRef([]),
    lock = useRef(false);
  // Preview and signature must use exactly the same bytes for the client's current choices.
  const readFile = useMemo(() => {
    let prepared;
    return () => {
      if (!makeReceipt) return blob;
      if (!prepared)
        prepared = makeReceipt(photoChoices).catch((error) => {
          prepared = null;
          throw error;
        });
      return prepared;
    };
  }, [blob, makeReceipt, photoChoices]);

  function choosePhotoChannel(key, value) {
    if (lock.current) return;
    if (strokes.current.length) {
      reset();
      setTraceHint("Vos choix ont changé. Tracez à nouveau votre signature.");
    }
    setPhotoChoices((previous) => ({ ...previous, [key]: value }));
  }
  function reset() {
    strokes.current = [];
    pointer.current = null;
    P([]);
  }
  function capture(ev, begin = false) {
    if (
      busy ||
      (begin
        ? ev.button !== 0 || pointer.current !== null
        : pointer.current !== ev.pointerId)
    )
      return;
    const svg = ev.currentTarget,
      box = svg.getBoundingClientRect();
    const relative = (n, span) => Math.max(0, Math.min(1, n / span));
    const point = [
      relative(ev.clientX - box.left, box.width),
      relative(ev.clientY - box.top, box.height),
    ];
    if (begin) {
      setTraceHint("");
      svg.setPointerCapture(ev.pointerId);
      pointer.current = ev.pointerId;
      strokes.current.push([point]);
    } else strokes.current.at(-1).push(point);
    P(strokes.current.map((stroke) => [...stroke]));
  }
  const drawn = paths.some((stroke) =>
    stroke.some(
      ([x, y]) => Math.hypot(x - stroke[0][0], y - stroke[0][1]) > 0.018,
    ),
  );
  async function sign() {
    if (lock.current || !consent || !name.trim() || !drawn) return;
    lock.current = true;
    B(true);
    E("");
    try {
      await onSign(
        await signPdf({
          blob: await readFile(),
          photoChoices: kind === "reception" ? photoChoices : undefined,
          kind,
          reference,
          chantier,
          signer: name.trim(),
          paths,
          example,
        }),
      );
    } catch (ex) {
      E(ex.message);
      lock.current = false;
      B(false);
    }
  }
  return (
    <Modal
      title={kind === "devis" ? "Signer le devis" : "Signer la réception"}
      close={() => {
        if (!lock.current) close();
      }}
      dirty={
        !busy &&
        (paths.length > 0 ||
          !!name ||
          consent ||
          photoChoices.web ||
          photoChoices.social)
      }
    >
      <div className="form-body signature-form">
        <b>
          {reference} · {chantier}
        </b>
        <p className="signature-summary">{summary}</p>
        <Button icon={Eye} onClick={() => V(true)}>
          Lire le document à signer
        </Button>
        <Field
          label="Nom et prénom du signataire"
          value={name}
          onChange={N}
          maxLength={110}
          disabled={busy}
          autoComplete="name"
        />
        <label className="switch">
          <input
            type="checkbox"
            checked={consent}
            disabled={busy}
            onChange={(e) => C(e.target.checked)}
          />
          {signatureConsent(kind)}
        </label>
        {kind === "reception" && (
          <fieldset
            className="signature-permissions"
            disabled={busy}
            aria-describedby="photo-purpose photo-optional"
          >
            <legend>Publication des photos du chantier</legend>
            <p id="photo-purpose">{photoPurpose}</p>
            {photoChannels.map(({ key, label }) => (
              <label className="switch" key={key}>
                <input
                  type="checkbox"
                  checked={photoChoices[key]}
                  onChange={(ev) => choosePhotoChannel(key, ev.target.checked)}
                />
                {label}
              </label>
            ))}
            <p id="photo-optional">
              Ces deux autorisations sont facultatives. Vous pouvez signer la
              réception en laissant les cases vides.
            </p>
          </fieldset>
        )}
        {traceHint && <p role="status">{traceHint}</p>}
        <div>
          <p id="tracer-signature">
            Tracez votre signature au doigt ou au stylet.
          </p>
          <svg
            className="signature-pad"
            aria-label="Zone de signature manuscrite"
            aria-describedby="tracer-signature"
            viewBox="0 0 600 200"
            preserveAspectRatio="none"
            onPointerDown={(e) => capture(e, true)}
            onPointerMove={(e) => capture(e)}
            onPointerUp={(e) => {
              if (pointer.current === e.pointerId) {
                capture(e);
                pointer.current = null;
              }
            }}
            onPointerCancel={(e) => {
              if (pointer.current === e.pointerId) {
                strokes.current.pop();
                P([...strokes.current]);
                pointer.current = null;
              }
            }}
            onLostPointerCapture={() => {
              pointer.current = null;
            }}
          >
            {paths.map((stroke, i) => (
              <polyline
                key={i}
                points={stroke
                  .map(([x, y]) => x * 600 + "," + y * 200)
                  .join(" ")}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </svg>
        </div>
        <div className="actions">
          <Button
            icon={RotateCcw}
            disabled={busy || !paths.length}
            onClick={reset}
          >
            Effacer le tracé
          </Button>
          <Button
            icon={PenLine}
            variant="primary"
            disabled={busy || !drawn || !consent || !name.trim()}
            onClick={sign}
          >
            {busy ? "Enregistrement…" : "Confirmer ma signature"}
          </Button>
        </div>
        {error && <p role="alert">{error}</p>}
        {preview && (
          <PdfPreview make={readFile} name={reference} close={() => V(false)} />
        )}
      </div>
    </Modal>
  );
}
