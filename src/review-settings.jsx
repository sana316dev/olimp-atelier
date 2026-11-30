import React, { useEffect, useState } from "react";
import { Download, ExternalLink, Link2, QrCode, ScanLine } from "lucide-react";
import QRCode from "qrcode";
import { Button, Field } from "./ui";
import { printableCode, qrOptions, reviewQrSize, safeReview } from "./qr-codes";

function SavedCode({ url }) {
  const [files, setFiles] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    if (!url) return;
    let current = true;
    Promise.all([
      QRCode.toDataURL(url, { ...qrOptions, width: 2048 }),
      QRCode.toString(url, { ...qrOptions, type: "svg" }),
    ])
      .then(([png, svg]) => {
        if (current)
          setFiles({
            png,
            svg: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
          });
      })
      .catch(() => {
        if (current)
          setError(
            "Le QR code est trop dense. Renseignez le lien court de la fiche Google.",
          );
      });
    return () => {
      current = false;
    };
  }, [url]);
  return (
    <div className="review-code">
      <div className="review-paper">
        {files ? (
          <img
            src={files.png}
            alt="QR code du lien d’avis Google enregistré"
            width="144"
            height="144"
          />
        ) : (
          <ScanLine size={45} strokeWidth={1.2} aria-hidden="true" />
        )}
      </div>
      {error ? (
        <small role="alert">{error}</small>
      ) : files ? (
        <div
          className="qr-downloads"
          role="group"
          aria-label="Télécharger le QR code seul"
        >
          <span aria-hidden="true">Télécharger</span>
          {["png", "svg"].map((format) => (
            <a
              className="btn"
              key={format}
              href={files[format]}
              download={"olimp-toitures-avis-google." + format}
              aria-label={"Télécharger le QR code en " + format.toUpperCase()}
            >
              <Download size={14} />
              {format.toUpperCase()}
            </a>
          ))}
        </div>
      ) : (
        <small>
          {url
            ? "Génération du QR code…"
            : "Enregistrez le lien pour afficher le QR code."}
        </small>
      )}
    </div>
  );
}

export function ReviewSettings({ stored, saveLink }) {
  const [draft, edit] = useState(null),
    [busy, setBusy] = useState(false),
    [feedback, setFeedback] = useState(null);
  const value = draft ?? stored,
    url = safeReview(stored);
  async function submit(ev) {
    ev.preventDefault();
    if (busy) return;
    const input = value.trim();
    const next = safeReview(input);
    if (input && !next) {
      setFeedback({
        error: true,
        text: "Collez un lien HTTPS complet de votre fiche Google.",
      });
      return;
    }
    if (next && !printableCode(next, reviewQrSize)) {
      setFeedback({
        error: true,
        text: "Ce lien est trop long pour le QR code imprimé. Copiez le lien court « Demander des avis » dans votre fiche Google.",
      });
      return;
    }
    setBusy(true);
    try {
      await saveLink(next);
      edit(null);
      setFeedback({
        text: next
          ? "Lien enregistré. Le QR code est prêt pour vos documents."
          : "Lien supprimé. Les prochains feuillets utiliseront vos coordonnées.",
      });
    } catch (ex) {
      setFeedback({ error: true, text: ex.message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel review-settings" aria-labelledby="review-heading">
      <header>
        <h2 id="review-heading">Avis Google</h2>
        <QrCode size={21} aria-hidden="true" />
      </header>
      <div className="review-layout">
        <form onSubmit={submit}>
          <Field
            label="Lien Google pour les avis"
            value={value}
            type="url"
            disabled={busy}
            placeholder="https://…"
            onChange={(v) => {
              edit(v);
              setFeedback(null);
            }}
          />
          <p>
            Collez le lien « Demander des avis » de votre fiche Google. Il sera
            repris dans les feuillets clients.
          </p>
          <Button
            variant="primary"
            icon={Link2}
            type="submit"
            disabled={busy || value === stored}
          >
            {busy ? "Enregistrement…" : "Enregistrer le lien"}
          </Button>
          {url && (
            <a
              className="review-open"
              href={url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ouvrir le lien enregistré <ExternalLink size={14} />
            </a>
          )}
        </form>
        <SavedCode key={url} url={url} />
      </div>
      {feedback && (
        <p className="notice" role={feedback.error ? "alert" : "status"}>
          {feedback.text}
        </p>
      )}
    </section>
  );
}
